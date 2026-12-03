// server/controllers/friendMatchController.js
const UserLocation = require('../models/UserLocation');
const FriendMatchHistory = require('../models/FriendMatchHistory');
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
const getRecommendations = async (req, res) => {
  try {
    const myId = req.user._id;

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

    // People I've already interacted with
    const history = await FriendMatchHistory.find({ userId: myId }).select('recommendedUserId').lean();
    const seenIds = history.map((h) => h.recommendedUserId);

    // People who blocked me or I blocked
    const blockRecords = await Block.find({
      $or: [{ blocker: myId }, { blocked: myId }]
    })
      .select('blocker blocked')
      .lean();
    const blockedIds = blockRecords.map((b) =>
      b.blocker.toString() === myId.toString() ? b.blocked : b.blocker
    );

    const excludeIds = [...seenIds, ...blockedIds, myId];

    // Find user locations that share at least the same country
    const candidateLocs = await UserLocation.find({
      userId: { $nin: excludeIds },
      locationConsent: true,
      friendMatchEnabled: true,
      $or: [
        { 'residentialAddress.country': myAddr.country },
        { 'alternativeAddress.country': myAddr.country }
      ]
    })
      .lean()
      .limit(200);

    if (!candidateLocs.length) {
      return res.json({ success: true, recommendations: [], reason: 'no_nearby' });
    }

    // Fetch user details for candidates
    const candidateUserIds = candidateLocs.map((l) => l.userId);
    const users = await User.find({
      _id: { $in: candidateUserIds },
      isBanned: { $ne: true },
      isDeactivated: { $ne: true },
      'deletionStatus.isDeleted': { $ne: true }
    })
      .select('_id username displayName avatarUrl bio privacySettings')
      .lean();

    const userMap = {};
    for (const u of users) userMap[u._id.toString()] = u;

    // Score & rank
    const scored = [];
    for (const loc of candidateLocs) {
      const user = userMap[loc.userId.toString()];
      if (!user) continue;

      const theirAddr =
        loc.selectedMatchLocation === 'alternative' && loc.hasAlternative
          ? loc.alternativeAddress
          : loc.residentialAddress;

      const score = matchScore(myAddr, theirAddr);
      if (score === 0) continue; // at least same country

      scored.push({
        user,
        distance: approxDistance(myAddr, theirAddr),
        score
      });
    }

    // Sort by score desc, then shuffle within same score tier
    scored.sort((a, b) => b.score - a.score);

    // Take top 10
    const top = scored.slice(0, 10);

    const recommendations = top.map(({ user, distance }) => ({
      _id: user._id,
      username: user.username,
      displayName: user.displayName || user.username,
      avatarUrl: user.avatarUrl || null,
      bio: user.bio || '',
      distance
    }));

    // Record as 'shown'
    const historyDocs = recommendations.map((r) => ({
      userId: myId,
      recommendedUserId: r._id,
      action: 'shown'
    }));
    if (historyDocs.length) {
      await FriendMatchHistory.insertMany(historyDocs, { ordered: false }).catch(() => {});
    }

    return res.json({ success: true, recommendations });
  } catch (err) {
    console.error('[friendMatch] getRecommendations:', err);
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
  recordMatchAction
};
