// server/controllers/friendMatchController.js
const UserLocation = require('../models/UserLocation');
const FriendMatchHistory = require('../models/FriendMatchHistory');
const FriendRequest = require('../models/FriendRequest');
const User = require('../models/User');
const Block = require('../models/Block');

// ───────────── helpers ─────────────

const REQUIRED_ADDR_FIELDS = ['country', 'state', 'city'];

function validateAddress(addr) {
  if (!addr) return false;
  for (const f of REQUIRED_ADDR_FIELDS) {
    if (!addr[f] || !String(addr[f]).trim()) return false;
  }
  return true;
}

function normalizeAddress(addr) {
  const fields = ['country', 'state', 'district', 'city', 'area', 'pinCode', 'details'];
  const out = {};
  for (const f of fields) {
    out[f] = (addr[f] || '').trim();
  }
  return out;
}

function approxDistance(myAddr, theirAddr) {
  if (myAddr.city && myAddr.city.toLowerCase() === theirAddr.city?.toLowerCase()) {
    return 'Same city';
  }
  if (myAddr.district && myAddr.district.toLowerCase() === theirAddr.district?.toLowerCase()) {
    return '~10–30 km away';
  }
  if (myAddr.state && myAddr.state.toLowerCase() === theirAddr.state?.toLowerCase()) {
    return '~30–200 km away';
  }
  if (myAddr.country && myAddr.country.toLowerCase() === theirAddr.country?.toLowerCase()) {
    return 'Same country';
  }
  return 'Far away';
}

// Match score: higher = closer
function matchScore(myAddr, theirAddr) {
  if (myAddr.city && myAddr.city.toLowerCase() === theirAddr.city?.toLowerCase()) return 4;
  if (myAddr.district && myAddr.district.toLowerCase() === theirAddr.district?.toLowerCase()) return 3;
  if (myAddr.state && myAddr.state.toLowerCase() === theirAddr.state?.toLowerCase()) return 2;
  if (myAddr.country && myAddr.country.toLowerCase() === theirAddr.country?.toLowerCase()) return 1;
  return 0;
}

// ───────────── GET /api/friend-match/location ─────────────
const getMyLocation = async (req, res) => {
  try {
    const loc = await UserLocation.findOne({ userId: req.user._id }).lean();
    return res.json({ success: true, location: loc || null });
  } catch (err) {
    console.error('[friendMatch] getMyLocation:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ───────────── PUT /api/friend-match/location ─────────────
const saveMyLocation = async (req, res) => {
  try {
    const {
      type, // 'residential' | 'alternative'
      address,
      selectedMatchLocation,
      friendMatchEnabled,
      locationConsent
    } = req.body;

    let loc = await UserLocation.findOne({ userId: req.user._id });
    if (!loc) {
      loc = new UserLocation({ userId: req.user._id });
    }

    if (type === 'residential' && address) {
      if (!validateAddress(address)) {
        return res.status(400).json({ success: false, message: 'Country, State, and City are required.' });
      }
      loc.residentialAddress = normalizeAddress(address);
      loc.hasResidential = true;
    } else if (type === 'alternative' && address) {
      if (!validateAddress(address)) {
        return res.status(400).json({ success: false, message: 'Country, State, and City are required.' });
      }
      loc.alternativeAddress = normalizeAddress(address);
      loc.hasAlternative = true;
    }

    if (selectedMatchLocation !== undefined) {
      loc.selectedMatchLocation = selectedMatchLocation;
    }
    if (typeof friendMatchEnabled === 'boolean') {
      loc.friendMatchEnabled = friendMatchEnabled;
    }
    if (typeof locationConsent === 'boolean') {
      loc.locationConsent = locationConsent;
    }

    await loc.save();
    return res.json({ success: true, location: loc });
  } catch (err) {
    console.error('[friendMatch] saveMyLocation:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ───────────── DELETE /api/friend-match/location/:type ─────────────
const deleteMyLocation = async (req, res) => {
  try {
    const { type } = req.params; // 'residential' | 'alternative'
    if (!['residential', 'alternative'].includes(type)) {
      return res.status(400).json({ success: false, message: 'Invalid location type.' });
    }

    const loc = await UserLocation.findOne({ userId: req.user._id });
    if (!loc) return res.json({ success: true });

    if (type === 'residential') {
      loc.residentialAddress = {};
      loc.hasResidential = false;
      if (loc.selectedMatchLocation === 'residential') {
        loc.selectedMatchLocation = loc.hasAlternative ? 'alternative' : 'residential';
      }
    } else {
      loc.alternativeAddress = {};
      loc.hasAlternative = false;
      if (loc.selectedMatchLocation === 'alternative') {
        loc.selectedMatchLocation = 'residential';
      }
    }

    await loc.save();
    return res.json({ success: true, location: loc });
  } catch (err) {
    console.error('[friendMatch] deleteMyLocation:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ───────────── GET /api/friend-match/recommendations ─────────────
const escapeRegex = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ciExact = (val) => (val ? new RegExp(`^${escapeRegex(val.trim())}$`, 'i') : null);

const shuffleArray = (arr) => {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

const getRecommendations = async (req, res) => {
  try {
    const myId = req.user._id;
    const expandGlobal = req.query.expand === 'true';
    const limit = Math.min(20, Math.max(5, Number(req.query.limit) || 10));
    const excludeParam = typeof req.query.exclude === 'string'
      ? req.query.exclude.split(',').filter(Boolean)
      : [];

    // Load my location
    const myLoc = await UserLocation.findOne({ userId: myId }).lean();
    if (!myLoc || !myLoc.locationConsent || !myLoc.friendMatchEnabled) {
      return res.json({ success: true, recommendations: [], reason: 'consent_or_disabled' });
    }

    const myAddr =
      myLoc.selectedMatchLocation === 'alternative' && myLoc.hasAlternative
        ? myLoc.alternativeAddress
        : myLoc.residentialAddress;

    if (!myAddr || !myAddr.city) {
      return res.json({ success: true, recommendations: [], reason: 'no_address' });
    }

    // Exclude users already skipped/requested/accepted + blocked + already in current client batch
    const history = await FriendMatchHistory.find({
      userId: myId,
      action: { $in: ['skipped', 'requested', 'accepted'] }
    })
      .select('recommendedUserId')
      .lean();
    const seenIds = history.map((h) => h.recommendedUserId);

    const blockRecords = await Block.find({
      $or: [{ blocker: myId }, { blocked: myId }]
    })
      .select('blocker blocked')
      .lean();
    const blockedIds = blockRecords.map((b) =>
      b.blocker.toString() === myId.toString() ? b.blocked : b.blocker
    );

    const excludeIds = [...seenIds, ...blockedIds, ...excludeParam, myId];

    const baseFilter = {
      userId: { $nin: excludeIds },
      locationConsent: true,
      friendMatchEnabled: true
    };

    const cityRx = ciExact(myAddr.city);
    const districtRx = ciExact(myAddr.district);
    const stateRx = ciExact(myAddr.state);
    const countryRx = ciExact(myAddr.country);

    // Progressive tier querying so large datasets never miss nearby users
    const collectedMap = new Map();
    let matchedScope = 'city';

    const addCandidates = (docs) => {
      for (const d of docs) {
        const uid = d.userId.toString();
        if (!collectedMap.has(uid)) collectedMap.set(uid, d);
      }
    };

    // Tier 1: Same City
    if (cityRx) {
      const tier1 = await UserLocation.find({
        ...baseFilter,
        $or: [
          { 'residentialAddress.city': cityRx },
          { 'alternativeAddress.city': cityRx }
        ]
      })
        .lean()
        .limit(40);
      addCandidates(tier1);
    }

    // Tier 2: Expand to District / State
    if (collectedMap.size < limit && (districtRx || stateRx)) {
      matchedScope = 'state';
      const tier2Or = [];
      if (districtRx) {
        tier2Or.push({ 'residentialAddress.district': districtRx }, { 'alternativeAddress.district': districtRx });
      }
      if (stateRx) {
        tier2Or.push({ 'residentialAddress.state': stateRx }, { 'alternativeAddress.state': stateRx });
      }
      const tier2 = await UserLocation.find({ ...baseFilter, $or: tier2Or }).lean().limit(40);
      addCandidates(tier2);
    }

    // Tier 3: Expand to Country
    if (collectedMap.size < limit && countryRx) {
      matchedScope = 'country';
      const tier3 = await UserLocation.find({
        ...baseFilter,
        $or: [
          { 'residentialAddress.country': countryRx },
          { 'alternativeAddress.country': countryRx }
        ]
      })
        .lean()
        .limit(60);
      addCandidates(tier3);
    }

    // Tier 4: Global fallback if area is empty or user requested global expansion
    if (collectedMap.size === 0 || (expandGlobal && collectedMap.size < limit)) {
      matchedScope = 'global';
      const tier4 = await UserLocation.find(baseFilter).lean().limit(60);
      addCandidates(tier4);
    }

    const candidateLocs = Array.from(collectedMap.values());
    if (!candidateLocs.length) {
      return res.json({ success: true, recommendations: [], hasMore: false, reason: 'no_nearby', scope: matchedScope });
    }

    // Fetch active, non-banned, non-deleted users (using real User schema fields: nickname, avatar)
    const candidateUserIds = candidateLocs.map((l) => l.userId);
    const [users, friendRequests] = await Promise.all([
      User.find({
        _id: { $in: candidateUserIds },
        isBanned: { $ne: true },
        isDeactivated: { $ne: true },
        'deletionStatus.isDeleted': { $ne: true }
      })
        .select('_id username nickname avatar bio privacySettings')
        .lean(),
      FriendRequest.find({
        status: { $in: ['pending', 'accepted'] },
        $or: [
          { sender: myId, recipient: { $in: candidateUserIds } },
          { recipient: myId, sender: { $in: candidateUserIds } }
        ]
      })
        .select('_id sender recipient status')
        .lean()
    ]);

    const myIdStr = myId.toString();
    const friendRelMap = new Map();
    for (const fr of friendRequests) {
      const sId = fr.sender.toString();
      const rId = fr.recipient.toString();
      const otherId = sId === myIdStr ? rId : sId;
      if (fr.status === 'accepted') {
        friendRelMap.set(otherId, { status: 'accepted', requestId: fr._id });
      } else if (fr.status === 'pending') {
        // Incoming takes priority if somehow both existed
        const prev = friendRelMap.get(otherId);
        if (!prev || prev.status !== 'incoming_pending') {
          friendRelMap.set(otherId, {
            status: rId === myIdStr ? 'incoming_pending' : 'outgoing_pending',
            requestId: fr._id
          });
        }
      }
    }

    const userMap = {};
    for (const u of users) userMap[u._id.toString()] = u;

    // Score & rank by proximity, shuffling within each score tier for variety
    const tiers = { 4: [], 3: [], 2: [], 1: [], 0: [] };
    for (const loc of candidateLocs) {
      const uid = loc.userId.toString();
      const user = userMap[uid];
      if (!user) continue;

      const rel = friendRelMap.get(uid);
      if (rel?.status === 'accepted') continue; // Already friends

      const theirAddr =
        loc.selectedMatchLocation === 'alternative' && loc.hasAlternative
          ? loc.alternativeAddress
          : loc.residentialAddress;

      const score = matchScore(myAddr, theirAddr);
      tiers[score].push({
        user,
        distance: score === 0 ? 'Global match' : approxDistance(myAddr, theirAddr),
        score,
        friendRequestStatus: rel?.status || 'none',
        friendRequestId: rel?.requestId || null
      });
    }

    const ranked = [
      ...shuffleArray(tiers[4]),
      ...shuffleArray(tiers[3]),
      ...shuffleArray(tiers[2]),
      ...shuffleArray(tiers[1]),
      ...shuffleArray(tiers[0])
    ];

    const top = ranked.slice(0, limit);
    const hasMore = ranked.length > limit;

    const recommendations = top.map(({ user, distance, friendRequestStatus, friendRequestId }) => ({
      _id: user._id,
      username: user.username,
      displayName: user.nickname || user.username,
      avatarUrl: user.avatar || null,
      bio: user.bio || '',
      distance,
      friendRequestStatus,
      friendRequestId
    }));

    return res.json({ success: true, recommendations, hasMore, scope: matchedScope });
  } catch (err) {
    console.error('[friendMatch] getRecommendations:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ───────────── POST /api/friend-match/reset-skipped ─────────────
const resetSkippedMatches = async (req, res) => {
  try {
    await FriendMatchHistory.deleteMany({ userId: req.user._id, action: 'skipped' });
    return res.json({ success: true, message: 'Skipped users restored.' });
  } catch (err) {
    console.error('[friendMatch] resetSkippedMatches:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ───────────── POST /api/friend-match/action ─────────────
const recordMatchAction = async (req, res) => {
  try {
    const { recommendedUserId, action } = req.body;
    if (!recommendedUserId || !['skipped', 'requested', 'accepted'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Invalid action or userId.' });
    }

    // Upsert — update existing history entry for this pair
    await FriendMatchHistory.findOneAndUpdate(
      { userId: req.user._id, recommendedUserId },
      { action },
      { upsert: true, new: true }
    );

    return res.json({ success: true });
  } catch (err) {
    console.error('[friendMatch] recordMatchAction:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

module.exports = {
  getMyLocation,
  saveMyLocation,
  deleteMyLocation,
  getRecommendations,
  recordMatchAction,
  resetSkippedMatches
};
