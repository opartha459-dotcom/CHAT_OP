
const mongoose = require('mongoose');

const User = require('../models/User');
const Block = require('../models/Block');
const Session = require('../models/Session');

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

const getUserId = (user) => user?._id?.toString() || user?.toString();

const isSameId = (a, b) => getUserId(a) === getUserId(b);

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const getSocketController = () => require('../sockets');

const isValidCallAccess = (setupSockets, callId, userId) => {
  if (
    !setupSockets ||
    typeof setupSockets.isCallParticipant !== 'function'
  ) {
    return false;
  }

  return setupSockets.isCallParticipant(callId, userId);
};

// --------------------------------------------------
// SEARCH USERS
// @route GET /api/users/search
// --------------------------------------------------

const searchUsers = async (req, res) => {
  try {
    const { query } = req.query;
    const currentUserId = req.user._id;

    if (
      typeof query !== 'string' ||
      query.trim().length < 1 ||
      query.trim().length > 50
    ) {
      return res.json({
        success: true,
        users: []
      });
    }

    const blocks = await Block.find({
      $or: [
        { blocker: currentUserId },
        { blocked: currentUserId }
      ]
    }).select('blocker blocked');

    const excludedUserIds = [
      currentUserId,
      ...blocks.map((block) =>
        isSameId(block.blocker, currentUserId)
          ? block.blocked
          : block.blocker
      )
    ];

    const searchRegex = new RegExp(
      escapeRegex(query.trim()),
      'i'
    );

    const filter = {
      _id: { $nin: excludedUserIds },
      isBanned: false,
      isDeactivated: false,
      isOfficial: { $ne: true },
      deletionStatus: 'active',
      'privacySettings.profileVisibility': { $ne: 'nobody' },
      $or: [
        { username: searchRegex },
        { nickname: searchRegex },
        { email: searchRegex },
        { phone: searchRegex }
      ]
    };

    const users = await User.find(filter)
      .select(
        'username nickname email phone avatar bio status lastSeen privacySettings e2eePublicKey role'
      )
      .limit(30)
      .lean();

    let businessRoleMap = new Map();
    const { businessId } = req.query;
    if (businessId && isValidObjectId(businessId) && users.length > 0) {
      const BusinessMember = require('../models/BusinessMember');
      const BusinessCustomer = require('../models/BusinessCustomer');
      const foundIds = users.map((u) => u._id);
      const [members, customers] = await Promise.all([
        BusinessMember.find({ business: businessId, user: { $in: foundIds }, status: 'active' }).select('user role title').lean(),
        BusinessCustomer.find({ business: businessId, linkedUser: { $in: foundIds }, membershipStatus: 'active' }).select('linkedUser customerType').lean()
      ]);
      for (const m of members) {
        businessRoleMap.set(m.user.toString(), m.role === 'owner' ? 'Business Owner' : (m.title || 'Staff'));
      }
      for (const c of customers) {
        const uid = c.linkedUser?.toString();
        if (uid && !businessRoleMap.has(uid)) {
          businessRoleMap.set(uid, `Customer (${c.customerType || 'retail'})`);
        }
      }
    }

    let liveOnlineUsers = null;
    try {
      const setupSockets = require('../sockets');
      liveOnlineUsers = setupSockets.getOnlineUsers ? setupSockets.getOnlineUsers() : null;
    } catch (e) { }

    const sanitizedUsers = users.map((user) => {
      const profileVisible =
        user.privacySettings?.profileVisibility !== 'nobody';

      const lastSeenVisible =
        user.privacySettings?.lastSeenVisibility !== 'nobody';

      const uId = user._id.toString();
      const isOnline = Boolean(liveOnlineUsers && liveOnlineUsers.has(uId) && liveOnlineUsers.get(uId)?.size > 0);

      return {
        _id: user._id,
        username: user.username,
        nickname: user.nickname || user.username,
        role: user.role || 'user',
        businessRole: businessRoleMap.get(uId) || null,
        avatar: profileVisible ? user.avatar : '',
        bio: profileVisible ? user.bio : '',
        status: lastSeenVisible ? (isOnline ? 'online' : 'offline') : 'offline',
        lastSeen: lastSeenVisible ? user.lastSeen : null,
        e2eePublicKey: user.e2eePublicKey || ''
      };
    });

    return res.json({
      success: true,
      users: sanitizedUsers
    });

  } catch (error) {
    console.error('[Search Users Error]', error);

    return res.status(500).json({
      success: false,
      message: 'Error searching users.'
    });
  }
};

// --------------------------------------------------
// GET USER PROFILE
// @route GET /api/users/:id
// --------------------------------------------------

const getUserProfile = async (req, res) => {
  try {
    const { id } = req.params;
    const currentUserId = req.user._id;

    if (!isValidObjectId(id)) {
      return res.status(404).json({
        success: false,
        message: 'User not found.'
      });
    }

    const isBlocked = await Block.findOne({
      $or: [
        { blocker: currentUserId, blocked: id },
        { blocker: id, blocked: currentUserId }
      ]
    });

    if (isBlocked) {
      return res.status(404).json({
        success: false,
        message: 'User not found or unavailable.'
      });
    }

    const targetUser = await User.findById(id)
      .select(
        'username nickname email avatar bio status lastSeen privacySettings chatSettings e2eePublicKey createdAt isBanned isDeactivated deletionStatus'
      )
      .lean();

    if (
      !targetUser ||
      targetUser.isBanned ||
      targetUser.isDeactivated ||
      targetUser.deletionStatus !== 'active'
    ) {
      return res.status(404).json({
        success: false,
        message: 'User not found.'
      });
    }

    const isOwnProfile = isSameId(currentUserId, targetUser._id);

    if (!isOwnProfile) {
      const profileVisible =
        targetUser.privacySettings?.profileVisibility !== 'nobody';

      const lastSeenVisible =
        targetUser.privacySettings?.lastSeenVisibility !== 'nobody';

      let liveOnlineUsers = null;
      try {
        const setupSockets = require('../sockets');
        liveOnlineUsers = setupSockets.getOnlineUsers ? setupSockets.getOnlineUsers() : null;
      } catch (e) { }

      const tId = targetUser._id.toString();
      const isOnline = Boolean(liveOnlineUsers && liveOnlineUsers.has(tId) && liveOnlineUsers.get(tId)?.size > 0);

      return res.json({
        success: true,
        user: {
          _id: targetUser._id,
          username: targetUser.username,
          nickname: targetUser.nickname || targetUser.username,
          avatar: profileVisible ? targetUser.avatar : '',
          bio: profileVisible ? targetUser.bio : '',
          status: lastSeenVisible ? (isOnline ? 'online' : 'offline') : 'offline',
          lastSeen: lastSeenVisible ? targetUser.lastSeen : null,
          e2eePublicKey: targetUser.e2eePublicKey || '',
          createdAt: targetUser.createdAt
        }
      });
    }

    // Never return internal account security fields.
    delete targetUser.isBanned;
    delete targetUser.isDeactivated;
    delete targetUser.deletionStatus;

    return res.json({
      success: true,
      user: targetUser
    });

  } catch (error) {
    console.error('[Get User Profile Error]', error);

    return res.status(500).json({
      success: false,
      message: 'Error retrieving user profile.'
    });
  }
};

// --------------------------------------------------
// UPDATE PROFILE
// @route PUT /api/users/profile
// --------------------------------------------------

const updateProfile = async (req, res) => {
  try {
    const {
      nickname,
      bio,
      avatar,
      e2eePublicKey
    } = req.body;

    const updateData = {};

    if (nickname !== undefined) {
      if (typeof nickname !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'Invalid nickname.'
        });
      }

      updateData.nickname = nickname.trim();
    }

    if (bio !== undefined) {
      if (typeof bio !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'Invalid bio.'
        });
      }

      updateData.bio = bio.trim();
    }

    if (avatar !== undefined) {
      if (typeof avatar !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'Invalid avatar.'
        });
      }

      updateData.avatar = avatar;
    }

    if (req.body.uploadedAvatars !== undefined && Array.isArray(req.body.uploadedAvatars)) {
      updateData.uploadedAvatars = req.body.uploadedAvatars.filter(
        (u) => typeof u === 'string' && u.trim().length > 0
      );
    } else if (avatar && avatar.trim()) {
      const existingUser = await User.findById(req.user._id).select('uploadedAvatars').lean();
      const prevAvatars = Array.isArray(existingUser?.uploadedAvatars) ? existingUser.uploadedAvatars : [];
      updateData.uploadedAvatars = [avatar.trim(), ...prevAvatars]
        .filter((u, idx, arr) => u && arr.indexOf(u) === idx)
        .slice(0, 30);
    }

    if (e2eePublicKey !== undefined) {
      if (typeof e2eePublicKey !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'Invalid encryption public key.'
        });
      }

      updateData.e2eePublicKey = e2eePublicKey;
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No profile fields provided.'
      });
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updateData },
      {
        new: true,
        runValidators: true
      }
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found.'
      });
    }

    return res.json({
      success: true,
      message: 'Profile updated successfully.',
      user: user.toJSON()
    });

  } catch (error) {
    console.error('[Update Profile Error]', error);

    return res.status(500).json({
      success: false,
      message: 'Error updating profile.'
    });
  }
};

// --------------------------------------------------
// UPDATE PRIVACY SETTINGS
// @route PUT /api/users/settings/privacy
// --------------------------------------------------

const updatePrivacySettings = async (req, res) => {
  try {
    const {
      profileVisibility,
      lastSeenVisibility,
      readReceipts,
      typingIndicators,
      groupAddPermission,
      statusAudience,
      statusAllowedUsers,
      statusExcludedUsers,
      statusViewReceipts
    } = req.body;

    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found.'
      });
    }

    if (!user.privacySettings) {
      user.privacySettings = {};
    }

    if (profileVisibility !== undefined) {
      user.privacySettings.profileVisibility = profileVisibility;
    }

    if (lastSeenVisibility !== undefined) {
      user.privacySettings.lastSeenVisibility = lastSeenVisibility;
    }

    if (readReceipts !== undefined) {
      user.privacySettings.readReceipts = readReceipts;
    }

    if (typingIndicators !== undefined) {
      user.privacySettings.typingIndicators = typingIndicators;
    }

    if (groupAddPermission !== undefined) {
      user.privacySettings.groupAddPermission = groupAddPermission;
    }

    if (statusAudience !== undefined) {
      user.privacySettings.statusAudience = statusAudience;
    }

    if (statusAllowedUsers !== undefined) {
      user.privacySettings.statusAllowedUsers = Array.isArray(statusAllowedUsers)
        ? statusAllowedUsers.map((u) => u._id || u)
        : [];
    }

    if (statusExcludedUsers !== undefined) {
      user.privacySettings.statusExcludedUsers = Array.isArray(statusExcludedUsers)
        ? statusExcludedUsers.map((u) => u._id || u)
        : [];
    }

    if (statusViewReceipts !== undefined) {
      user.privacySettings.statusViewReceipts = Boolean(statusViewReceipts);
    }

    await user.save();

    const populatedUser = await User.findById(user._id)
      .populate('privacySettings.statusAllowedUsers', 'username nickname avatar')
      .populate('privacySettings.statusExcludedUsers', 'username nickname avatar')
      .lean();

    return res.json({
      success: true,
      message: 'Privacy settings saved.',
      privacySettings: populatedUser.privacySettings,
      user: populatedUser
    });

  } catch (error) {
    console.error('[Privacy Settings Error]', error);

    return res.status(500).json({
      success: false,
      message: 'Error updating privacy settings.'
    });
  }
};

// --------------------------------------------------
// UPDATE CHAT SETTINGS
// @route PUT /api/users/settings/chat
// --------------------------------------------------

const updateChatSettings = async (req, res) => {
  try {
    const {
      theme,
      accentColor,
      fontSize,
      soundEnabled,
      notificationPreferences,
      isCustomTheme,
      customTheme,
      resetToDefault
    } = req.body;

    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found.'
      });
    }

    if (!user.chatSettings) {
      user.chatSettings = {};
    }

    if (resetToDefault === true) {
      user.chatSettings.isCustomTheme = false;
      user.chatSettings.customTheme = undefined;
    } else {
      if (isCustomTheme !== undefined) {
        user.chatSettings.isCustomTheme = Boolean(isCustomTheme);
      }
      if (customTheme !== undefined && typeof customTheme === 'object') {
        user.chatSettings.customTheme = {
          ...(user.chatSettings.customTheme || {}),
          ...customTheme
        };
      }
    }

    if (theme !== undefined) {
      user.chatSettings.theme = theme;
    }

    if (accentColor !== undefined) {
      user.chatSettings.accentColor = accentColor;
    }

    if (fontSize !== undefined) {
      user.chatSettings.fontSize = fontSize;
    }

    if (soundEnabled !== undefined) {
      user.chatSettings.soundEnabled = soundEnabled;
    }

    if (notificationPreferences !== undefined) {
      if (
        typeof notificationPreferences !== 'object' ||
        notificationPreferences === null ||
        Array.isArray(notificationPreferences)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid notification preferences.'
        });
      }

      user.chatSettings.notificationPreferences = {
        ...user.chatSettings.notificationPreferences,
        ...notificationPreferences
      };
    }

    await user.save();

    return res.json({
      success: true,
      message: 'Chat settings saved.',
      chatSettings: user.chatSettings
    });

  } catch (error) {
    console.error('[Chat Settings Error]', error);

    return res.status(500).json({
      success: false,
      message: 'Error updating chat settings.'
    });
  }
};

// --------------------------------------------------
// BLOCK USER
// @route POST /api/users/block/:id
// --------------------------------------------------

const blockUser = async (req, res) => {
  try {
    const targetUserId = req.params.id;
    const currentUserId = req.user._id;

    if (!isValidObjectId(targetUserId)) {
      return res.status(404).json({
        success: false,
        message: 'User not found.'
      });
    }

    if (isSameId(targetUserId, currentUserId)) {
      return res.status(400).json({
        success: false,
        message: 'You cannot block yourself.'
      });
    }

    const targetUser = await User.findById(targetUserId);

    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: 'User not found.'
      });
    }

    await Block.findOneAndUpdate(
      {
        blocker: currentUserId,
        blocked: targetUserId
      },
      {
        $setOnInsert: {
          blocker: currentUserId,
          blocked: targetUserId
        }
      },
      {
        upsert: true,
        new: true
      }
    );

    return res.json({
      success: true,
      message: `Successfully blocked @${targetUser.username}.`
    });

  } catch (error) {
    console.error('[Block User Error]', error);

    return res.status(500).json({
      success: false,
      message: 'Error blocking user.'
    });
  }
};

// --------------------------------------------------
// UNBLOCK USER
// @route POST /api/users/unblock/:id
// --------------------------------------------------

const unblockUser = async (req, res) => {
  try {
    const targetUserId = req.params.id;

    if (!isValidObjectId(targetUserId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid user ID.'
      });
    }

    await Block.findOneAndDelete({
      blocker: req.user._id,
      blocked: targetUserId
    });

    return res.json({
      success: true,
      message: 'User unblocked successfully.'
    });

  } catch (error) {
    console.error('[Unblock User Error]', error);

    return res.status(500).json({
      success: false,
      message: 'Error unblocking user.'
    });
  }
};

// --------------------------------------------------
// GET BLOCKED USERS
// @route GET /api/users/blocked
// --------------------------------------------------

const getBlockedUsers = async (req, res) => {
  try {
    const blocks = await Block.find({
      blocker: req.user._id
    })
      .populate('blocked', 'username nickname avatar')
      .lean();

    const blockedList = blocks
      .filter((block) => block.blocked)
      .map((block) => ({
        _id: block.blocked._id,
        username: block.blocked.username,
        nickname:
          block.blocked.nickname || block.blocked.username,
        avatar: block.blocked.avatar,
        blockedAt: block.createdAt
      }));

    return res.json({
      success: true,
      blockedUsers: blockedList
    });

  } catch (error) {
    console.error('[Get Blocked Users Error]', error);

    return res.status(500).json({
      success: false,
      message: 'Error fetching blocked users.'
    });
  }
};

// --------------------------------------------------
// GET ACTIVE SESSIONS
// @route GET /api/users/sessions
// --------------------------------------------------

const getActiveSessions = async (req, res) => {
  try {
    const sessions = await Session.find({
      user: req.user._id,
      isValid: true
    })
      .sort({ lastActive: -1 })
      .lean();

    const sessionList = sessions.map((session) => ({
      _id: session._id,
      deviceType: session.deviceType,
      os: session.os,
      browser: session.browser,
      ip: session.ip,
      lastActive: session.lastActive,
      isCurrent: isSameId(session._id, req.sessionId)
    }));

    return res.json({
      success: true,
      sessions: sessionList
    });

  } catch (error) {
    console.error('[Get Sessions Error]', error);

    return res.status(500).json({
      success: false,
      message: 'Error fetching sessions.'
    });
  }
};

// --------------------------------------------------
// REVOKE SESSION
// @route DELETE /api/users/sessions/:id
// --------------------------------------------------

const revokeSession = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid session ID.'
      });
    }

    const session = await Session.findOne({
      _id: id,
      user: req.user._id,
      isValid: true
    });

    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'Session not found or already revoked.'
      });
    }

    session.isValid = false;

    await session.save();

    return res.json({
      success: true,
      message: 'Session revoked successfully.'
    });

  } catch (error) {
    console.error('[Revoke Session Error]', error);

    return res.status(500).json({
      success: false,
      message: 'Error revoking session.'
    });
  }
};

// --------------------------------------------------
// REVOKE ALL OTHER SESSIONS (PRESERVE CURRENT DEVICE)
// @route DELETE /api/users/sessions/others
// --------------------------------------------------

const revokeOtherSessions = async (req, res) => {
  try {
    const query = {
      user: req.user._id,
      isValid: true
    };
    if (req.sessionId) {
      query._id = { $ne: req.sessionId };
    }

    const result = await Session.updateMany(query, { $set: { isValid: false } });

    return res.json({
      success: true,
      revokedCount: result.modifiedCount || 0,
      message: 'All other devices have been logged out.'
    });
  } catch (error) {
    console.error('[Revoke Other Sessions Error]', error);

    return res.status(500).json({
      success: false,
      message: 'Error revoking other sessions.'
    });
  }
};

// --------------------------------------------------
// SEARCH MENTION CANDIDATES (SCALABLE / PAGINATED)
// - Normal users: ONLY their contacts (or active group participants)
// - Admins: ALL users (with pagination for large datasets)
// @route GET /api/users/mentions/search?q=...&scope=contacts|all&page=1&limit=20
// --------------------------------------------------

const isAdminRoleUser = (user) =>
  user?.role === 'admin' ||
  user?.role === 'super_admin' ||
  Boolean(user?.customRole);

const searchMentionUsers = async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.max(1, Math.min(50, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;
    const isAdminUser = isAdminRoleUser(req.user);
    const requestedScope = String(req.query.scope || 'contacts').toLowerCase();
    const allowAll = isAdminUser && requestedScope === 'all';

    const query = {
      _id: { $ne: req.user._id },
      isBanned: { $ne: true }
    };

    if (!allowAll) {
      const { getUserContactIds } = require('../utils/mentions');
      const contactIds = await getUserContactIds(req.user._id);
      const scopeOr = [
        { isOfficial: true },
        { role: { $in: ['admin', 'super_admin'] } }
      ];
      if (contactIds.length > 0) {
        scopeOr.unshift({ _id: { $in: contactIds } });
      }
      query.$and = [{ $or: scopeOr }];
    }

    if (q) {
      const safeRegex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ username: safeRegex }, { nickname: safeRegex }];
    }

    const [users, total] = await Promise.all([
      User.find(query)
        .select('_id username nickname avatar isOfficial')
        .sort({ isOfficial: -1, username: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments(query)
    ]);

    return res.json({
      success: true,
      users,
      total,
      page,
      hasMore: skip + users.length < total,
      scope: allowAll ? 'all' : 'contacts'
    });
  } catch (error) {
    console.error('[Mention Search Error]', error);
    return res.status(500).json({ success: false, message: 'Failed to search mention candidates.' });
  }
};

const getMyMentions = async (req, res) => {
  try {
    const Mention = require('../models/Mention');
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.max(1, Math.min(50, Number(req.query.limit) || 25));
    const skip = (page - 1) * limit;

    const query = { recipient: req.user._id };
    const [mentions, total, unreadCount] = await Promise.all([
      Mention.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('sender', 'username nickname avatar isOfficial')
        .lean(),
      Mention.countDocuments(query),
      Mention.countDocuments({ ...query, isRead: false })
    ]);

    return res.json({
      success: true,
      mentions,
      total,
      unreadCount,
      page,
      hasMore: skip + mentions.length < total
    });
  } catch (error) {
    console.error('[Get My Mentions Error]', error);
    return res.status(500).json({ success: false, message: 'Failed to load mentions.' });
  }
};

const markMentionRead = async (req, res) => {
  try {
    const Mention = require('../models/Mention');
    await Mention.updateOne(
      { _id: req.params.id, recipient: req.user._id },
      { $set: { isRead: true, readAt: new Date() } }
    );
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ success: false, message: 'Failed to mark mention read.' });
  }
};

// --------------------------------------------------
// UPLOAD FILE
// @route POST /api/users/upload
// --------------------------------------------------

const uploadFile = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file provided.'
      });
    }

    const SystemConfig = require('../models/SystemConfig');
    const cfg = await SystemConfig.findOne({ key: 'system_settings' }).lean();
    const flags = cfg?.featureFlags || {};

    if (req.query?.purpose === 'upi_qr' && flags.businessUpiQrEnabled === false) {
      return res.status(403).json({
        success: false,
        featureDisabled: true,
        message: 'UPI QR image upload is currently disabled by PulseChat Admin.'
      });
    }

    const mime = String(req.file.mimetype || '').toLowerCase();
    const isImage = mime.startsWith('image/');
    const isVideo = mime.startsWith('video/');
    const isAdminUser = isAdminRoleUser(req.user);
    const requestedScope = String(req.query?.scope || req.body?.scope || 'user').toLowerCase();
    const isOfficialUpload =
      Boolean(req.user?.isOfficial) || (requestedScope === 'official' && isAdminUser);
    const rawDuration = Number(req.query?.durationSeconds ?? req.body?.durationSeconds ?? 0);
    const durationSeconds = Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : 0;

    // Helper to remove temporary multer file on early rejection/errors
    const cleanupTempFile = () => {
      try {
        if (req.file?.path && require('fs').existsSync(req.file.path)) {
          require('fs').unlink(req.file.path, () => {});
        }
      } catch {}
    };

    // Verify actual magic bytes for uploaded images to block spoofed extensions/MIME types
    if (isImage && req.file?.path) {
      const fs = require('fs');
      const fd = fs.openSync(req.file.path, 'r');
      const header = Buffer.alloc(16);
      try {
        fs.readSync(fd, header, 0, 16, 0);
      } finally {
        fs.closeSync(fd);
      }
      const isJpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
      const isPng =
        header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47;
      const isGif = header.toString('ascii', 0, 4) === 'GIF8';
      const isWebp =
        header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP';
      const isBmp = header[0] === 0x42 && header[1] === 0x4d;
      const isAvif =
        header.toString('ascii', 4, 8) === 'ftyp' &&
        (header.toString('ascii', 8, 12) === 'avif' ||
          header.toString('ascii', 8, 12) === 'avis' ||
          header.toString('ascii', 8, 12) === 'mif1');

      if (!(isJpeg || isPng || isGif || isWebp || isBmp || isAvif)) {
        cleanupTempFile();
        return res.status(400).json({
          success: false,
          message: 'Security block: file content does not match a valid image format.'
        });
      }
    }

    // Enforce admin-configured photo/video limits & video duration (Official excluded)
    if (!isOfficialUpload && (isImage || isVideo)) {
      if (isVideo) {
        const maxDur = Number(flags.maxVideoDurationSeconds ?? 60);
        if (maxDur > 0 && durationSeconds > maxDur + 0.75) {
          cleanupTempFile();
          return res.status(400).json({
            success: false,
            limitExceeded: true,
            message: `Video exceeds the maximum allowed duration of ${maxDur} seconds. Please trim it first.`
          });
        }
      }

      const period = String(flags.mediaQuotaPeriod || 'unlimited').toLowerCase();
      const limit = isVideo
        ? Number(flags.maxVideoUploadsPerPeriod || 0)
        : Number(flags.maxPhotoUploadsPerPeriod || 0);

      if (period !== 'unlimited' && limit > 0) {
        const now = Date.now();
        const customDays = Math.max(1, Number(flags.mediaQuotaCustomDays || 7));
        const periodDays =
          period === 'day'
            ? 1
            : period === 'month'
              ? 30
              : period === 'year'
                ? 365
                : customDays;
        const since = new Date(now - periodDays * 24 * 60 * 60 * 1000);
        const periodLabel =
          period === 'day'
            ? 'day'
            : period === 'month'
              ? 'month'
              : period === 'year'
                ? 'year'
                : `${customDays} days`;

        const MediaUploadLog = require('../models/MediaUploadLog');
        const usedCount = await MediaUploadLog.countDocuments({
          user: req.user._id,
          mediaType: isVideo ? 'video' : 'image',
          isOfficial: { $ne: true },
          createdAt: { $gte: since }
        });

        if (usedCount >= limit) {
          cleanupTempFile();
          return res.status(429).json({
            success: false,
            limitExceeded: true,
            usedCount,
            limit,
            period: periodLabel,
            message: `${isVideo ? 'Video' : 'Photo'} upload limit reached (${usedCount}/${limit} per ${periodLabel}).`
          });
        }
      }
    }

    const storageService = require('../services/storage');

    const result = await storageService.upload(req.file, {
      bypassUploadToggle: isAdminUser
    });

    if (isImage || isVideo) {
      const MediaUploadLog = require('../models/MediaUploadLog');
      MediaUploadLog.create({
        user: req.user._id,
        mediaType: isVideo ? 'video' : 'image',
        scope: isOfficialUpload ? 'official' : requestedScope === 'business' ? 'business' : 'user',
        isOfficial: isOfficialUpload,
        durationSeconds,
        fileSize: result.fileSize || req.file.size || 0
      }).catch((logErr) => console.warn('[MediaUploadLog]', logErr.message));
    }

    return res.json({
      success: true,
      url: result.url,
      fileUrl: result.url,
      fileName: result.fileName,
      fileSize: result.fileSize,
      fileMimeType: result.fileMimeType,
      provider: result.provider,
      durationSeconds
    });

  } catch (error) {
    try {
      if (req.file?.path && require('fs').existsSync(req.file.path)) {
        require('fs').unlink(req.file.path, () => {});
      }
    } catch {}
    console.error('[Upload Error]', error);
    const isDisabled = String(error.message || '').toLowerCase().includes('disabled by the administrator');
    return res.status(isDisabled ? 403 : 500).json({
      success: false,
      message: error.message || 'File upload processing failed.'
    });
  }
};

// --------------------------------------------------
// GET PUSH PUBLIC KEY
// @route GET /api/users/push-key
// --------------------------------------------------

const getPushPublicKey = (req, res) => {
  try {
    const { getVapidPublicKey } = require('../utils/webPush');

    return res.json({
      success: true,
      publicKey: getVapidPublicKey()
    });

  } catch (error) {
    console.error('[Push Key Error]', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve push public key.'
    });
  }
};

// --------------------------------------------------
// SUBSCRIBE PUSH
// @route POST /api/users/push-subscribe
// --------------------------------------------------

const subscribePush = async (req, res) => {
  try {
    const { subscription } = req.body;

    if (
      !subscription ||
      typeof subscription.endpoint !== 'string' ||
      !subscription.endpoint ||
      !subscription.keys ||
      typeof subscription.keys.p256dh !== 'string' ||
      typeof subscription.keys.auth !== 'string'
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid subscription data.'
      });
    }

    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found.'
      });
    }

    // Ensure this browser/device endpoint belongs ONLY to the currently logged-in user
    // (prevents sender/caller from receiving notifications meant for a previous account on this device)
    await User.updateMany(
      { _id: { $ne: req.user._id }, 'pushSubscriptions.endpoint': subscription.endpoint },
      { $pull: { pushSubscriptions: { endpoint: subscription.endpoint } } }
    );

    if (!user.pushSubscriptions) {
      user.pushSubscriptions = [];
    }

    const existingSubscription = user.pushSubscriptions.find(
      (item) => item.endpoint === subscription.endpoint
    );

    if (existingSubscription) {
      existingSubscription.keys = {
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth
      };
    } else {
      user.pushSubscriptions.push({
        endpoint: subscription.endpoint,
        keys: {
          p256dh: subscription.keys.p256dh,
          auth: subscription.keys.auth
        }
      });
    }

    await user.save();

    return res.json({
      success: true,
      message: 'Push subscription registered successfully.'
    });

  } catch (error) {
    console.error('[Push Subscribe Error]', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to save push subscription.'
    });
  }
};

// --------------------------------------------------
// UNSUBSCRIBE PUSH
// @route POST /api/users/push-unsubscribe
// --------------------------------------------------

const unsubscribePush = async (req, res) => {
  try {
    const { endpoint } = req.body;

    if (!endpoint || typeof endpoint !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Endpoint is required.'
      });
    }

    await User.findByIdAndUpdate(
      req.user._id,
      {
        $pull: {
          pushSubscriptions: { endpoint }
        }
      }
    );

    return res.json({
      success: true,
      message: 'Push subscription removed successfully.'
    });

  } catch (error) {
    console.error('[Push Unsubscribe Error]', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to remove push subscription.'
    });
  }
};

// --------------------------------------------------
// GET ACTIVE CALL INFO
// @route GET /api/users/call/:callId
// --------------------------------------------------

const getCallInfo = (req, res) => {
  try {
    const { callId } = req.params;
    const currentUserId = getUserId(req.user);

    if (!callId || typeof callId !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Invalid call ID.'
      });
    }

    const setupSockets = getSocketController();

    const call = setupSockets.getActiveCall
      ? setupSockets.getActiveCall(callId)
      : null;

    if (
      !call ||
      call.logged ||
      !isValidCallAccess(setupSockets, callId, currentUserId)
    ) {
      return res.status(404).json({
        success: false,
        message: 'Call has ended or does not exist.'
      });
    }

    return res.json({
      success: true,
      call: {
        callId,
        conversationId: call.conversationId,
        isGroup: call.isGroup,
        callType: call.callType,
        caller: {
          _id: call.callerId,
          username: call.callerUsername || 'Caller',
          nickname: call.callerNickname || 'Caller',
          avatar: call.callerAvatar || ''
        }
      }
    });

  } catch (error) {
    console.error('[Get Call Info Error]', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve call information.'
    });
  }
};

// --------------------------------------------------
// DECLINE CALL
// @route POST /api/users/call/:callId/decline
// --------------------------------------------------

const declineCall = async (req, res) => {
  try {
    const { callId } = req.params;
    const { reason } = req.body || {};

    if (!callId || typeof callId !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Invalid call ID.'
      });
    }

    const setupSockets = getSocketController();

    if (
      !setupSockets.declineCall ||
      !isValidCallAccess(
        setupSockets,
        callId,
        getUserId(req.user)
      )
    ) {
      return res.status(404).json({
        success: false,
        message: 'Call not found or you are not authorized.'
      });
    }

    const success = await setupSockets.declineCall(
      callId,
      req.user,
      typeof reason === 'string' ? reason : 'declined'
    );

    return res.json({
      success,
      message: success
        ? 'Call declined.'
        : 'Call already ended or not found.'
    });

  } catch (error) {
    console.error('[Call Decline Error]', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to decline call.'
    });
  }
};

// --------------------------------------------------
// ANSWER CALL
// @route POST /api/users/call/:callId/answer
// --------------------------------------------------

const answerCall = async (req, res) => {
  try {
    const { callId } = req.params;

    if (!callId || typeof callId !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Invalid call ID.'
      });
    }

    const setupSockets = getSocketController();

    if (
      !setupSockets.answerCall ||
      !isValidCallAccess(
        setupSockets,
        callId,
        getUserId(req.user)
      )
    ) {
      return res.status(404).json({
        success: false,
        message: 'Call not found or you are not authorized.'
      });
    }

    const success = await setupSockets.answerCall(
      callId,
      req.user
    );

    return res.json({
      success,
      message: success
        ? 'Call marked as answered.'
        : 'Call already ended or not found.'
    });

  } catch (error) {
    console.error('[Call Answer Error]', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to answer call.'
    });
  }
};

// --------------------------------------------------
// GET CURRENT USER MEDIA (Profile, Business UPI/Logo, Developer Images/Videos)
// @route GET /api/users/my-media
// --------------------------------------------------
const getMyMedia = async (req, res) => {
  try {
    const Business = require('../models/Business');
    const BusinessStory = require('../models/BusinessStory');
    const AppListing = require('../models/AppListing');
    const Status = require('../models/Status');
    const Message = require('../models/Message');

    const [user, businesses, apps, myStatuses, myChatMessages] = await Promise.all([
      User.findById(req.user._id)
        .select('avatar uploadedAvatars developerAccessStatus developerModeEnabled')
        .lean(),
      Business.find({ owner: req.user._id, status: { $ne: 'deleted' } })
        .select('name logoUrl logo invoiceSettings.upiQrUrl invoiceSettings.upiQrHistory invoiceSettings.upiQrTransform invoiceSettings.upiId')
        .sort({ createdAt: -1 })
        .lean(),
      AppListing.find({ createdBy: req.user._id })
        .select('name iconUrl bannerUrl videoUrl category approvalStatus isEnabled createdAt')
        .sort({ createdAt: -1 })
        .lean(),
      Status.find({ user: req.user._id, isAdminStory: { $ne: true } })
        .select('type mediaUrl mediaType backgroundImageUrl spriteGrid createdAt')
        .sort({ createdAt: -1 })
        .limit(80)
        .lean(),
      Message.find({
        sender: req.user._id,
        fileUrl: { $exists: true, $ne: '' },
        messageType: { $in: ['image', 'video'] }
      })
        .select('fileUrl fileName fileMimeType messageType spriteGrid createdAt')
        .sort({ createdAt: -1 })
        .limit(80)
        .lean()
    ]);

    const bizIds = (businesses || []).map((b) => b._id);
    const bizStories = bizIds.length > 0
      ? await BusinessStory.find({ business: { $in: bizIds } })
          .select('mediaUrl mediaType backgroundImageUrl spriteGrid createdAt business')
          .sort({ createdAt: -1 })
          .limit(60)
          .lean()
      : [];

    const currentAvatar = user?.avatar || '';
    const uploadedAvatars = Array.from(
      new Set([
        ...(currentAvatar ? [currentAvatar] : []),
        ...(Array.isArray(user?.uploadedAvatars) ? user.uploadedAvatars : [])
      ].filter(Boolean))
    );

    const developerImages = [];
    const developerVideos = [];
    for (const app of apps || []) {
      if (app.iconUrl) {
        developerImages.push({
          appId: app._id,
          appName: app.name,
          field: 'iconUrl',
          label: 'App Icon',
          url: app.iconUrl,
          createdAt: app.createdAt
        });
      }
      if (app.bannerUrl) {
        developerImages.push({
          appId: app._id,
          appName: app.name,
          field: 'bannerUrl',
          label: 'App Banner',
          url: app.bannerUrl,
          createdAt: app.createdAt
        });
      }
      if (app.videoUrl) {
        developerVideos.push({
          appId: app._id,
          appName: app.name,
          field: 'videoUrl',
          label: 'Preview Video',
          url: app.videoUrl,
          createdAt: app.createdAt
        });
      }
    }

    // Categorized reusable story & chat media (deduplicated by URL)
    const seenStoryUrls = new Set();
    const storyMedia = [];
    for (const s of myStatuses || []) {
      const candidates = [];
      if (s.mediaUrl) {
        const isVid = s.mediaType === 'video' || /\.(mp4|webm|mov)(\?|$)/i.test(s.mediaUrl);
        candidates.push({
          url: s.mediaUrl,
          kind: isVid ? 'video' : 'image',
          label: s.mediaType === 'image-grid' ? 'Story Collage' : isVid ? 'Story Video' : 'Story Photo',
          spriteGrid: s.spriteGrid || null,
          createdAt: s.createdAt
        });
      }
      if (s.backgroundImageUrl) {
        candidates.push({ url: s.backgroundImageUrl, kind: 'image', label: 'Story BG', createdAt: s.createdAt });
      }
      for (const c of candidates) {
        const clean = String(c.url).split('#')[0];
        if (!clean || seenStoryUrls.has(clean)) continue;
        seenStoryUrls.add(clean);
        storyMedia.push(c);
      }
    }

    const seenChatUrls = new Set();
    const chatMedia = [];
    for (const m of myChatMessages || []) {
      const clean = String(m.fileUrl || '').split('#')[0];
      if (!clean || seenChatUrls.has(clean)) continue;
      seenChatUrls.add(clean);
      const isVid = m.messageType === 'video' || String(m.fileMimeType || '').startsWith('video/');
      chatMedia.push({
        url: m.fileUrl,
        kind: isVid ? 'video' : 'image',
        label: m.fileName || (isVid ? 'Chat Video' : 'Chat Photo'),
        spriteGrid: m.spriteGrid || null,
        createdAt: m.createdAt
      });
    }

    const seenBizUrls = new Set();
    const businessStoryMedia = [];
    for (const bs of bizStories || []) {
      const items = [];
      if (bs.mediaUrl) {
        const isVid = bs.mediaType === 'video' || /\.(mp4|webm|mov)(\?|$)/i.test(bs.mediaUrl);
        items.push({
          url: bs.mediaUrl,
          kind: isVid ? 'video' : 'image',
          label: isVid ? 'Business Video' : 'Business Photo',
          spriteGrid: bs.spriteGrid || null,
          createdAt: bs.createdAt
        });
      }
      if (bs.backgroundImageUrl) {
        items.push({ url: bs.backgroundImageUrl, kind: 'image', label: 'Business BG', createdAt: bs.createdAt });
      }
      for (const it of items) {
        const clean = String(it.url).split('#')[0];
        if (!clean || seenBizUrls.has(clean)) continue;
        seenBizUrls.add(clean);
        businessStoryMedia.push(it);
      }
    }

    return res.json({
      success: true,
      profile: {
        currentAvatar,
        uploadedAvatars
      },
      stories: storyMedia,
      chatMedia,
      businessStories: businessStoryMedia,
      businesses: (businesses || []).map((b) => ({
        _id: b._id,
        name: b.name,
        logo: b.logoUrl || b.logo || '',
        upiQrUrl: b.invoiceSettings?.upiQrUrl || '',
        upiQrHistory: Array.from(
          new Set([
            ...(b.invoiceSettings?.upiQrUrl ? [b.invoiceSettings.upiQrUrl] : []),
            ...(Array.isArray(b.invoiceSettings?.upiQrHistory) ? b.invoiceSettings.upiQrHistory : [])
          ].filter(Boolean))
        ),
        upiQrTransform: b.invoiceSettings?.upiQrTransform || { scale: 1, rotation: 0, offsetX: 0, offsetY: 0 },
        upiId: b.invoiceSettings?.upiId || ''
      })),
      developer: {
        isDeveloper: user?.developerAccessStatus === 'approved' || (apps && apps.length > 0),
        images: developerImages,
        videos: developerVideos
      }
    });
  } catch (err) {
    console.error('[getMyMedia]', err);
    return res.status(500).json({ success: false, message: 'Failed to load user media.' });
  }
};

// --------------------------------------------------
// EXPORT CONTROLLERS
// --------------------------------------------------

module.exports = {
  searchUsers,
  getUserProfile,
  updateProfile,
  getMyMedia,
  updatePrivacySettings,
  updateChatSettings,
  blockUser,
  unblockUser,
  getBlockedUsers,
  getActiveSessions,
  revokeSession,
  revokeOtherSessions,
  uploadFile,
  searchMentionUsers,
  getMyMentions,
  markMentionRead,
  getPushPublicKey,
  subscribePush,
  unsubscribePush,
  getCallInfo,
  declineCall,
  answerCall
};
