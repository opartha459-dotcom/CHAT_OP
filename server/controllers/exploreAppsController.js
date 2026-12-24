// server/controllers/exploreAppsController.js
const AppListing = require('../models/AppListing');
const User = require('../models/User');

// ───────────── GET /api/explore-apps (public) ─────────────
const APPROVED_APP_FILTER = {
  isEnabled: true,
  $or: [{ approvalStatus: 'approved' }, { approvalStatus: { $exists: false } }]
};

const getPublicApps = async (req, res) => {
  try {
    const apps = await AppListing.find(APPROVED_APP_FILTER)
      .populate('createdBy', 'username nickname')
      .sort({ isFeatured: -1, displayOrder: 1, createdAt: -1 })
      .lean();
    return res.json({ success: true, apps });
  } catch (err) {
    console.error('[exploreApps] getPublicApps:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ───────────── GET /api/admin/apps ─────────────
const getAdminApps = async (req, res) => {
  try {
    const apps = await AppListing.find({})
      .populate('createdBy', 'username nickname email')
      .sort({ displayOrder: 1, createdAt: -1 })
      .lean();
    return res.json({ success: true, apps });
  } catch (err) {
    console.error('[exploreApps] getAdminApps:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ───────────── POST /api/admin/apps ─────────────
const createApp = async (req, res) => {
  try {
    const {
      name,
      description,
      about,
      features,
      iconUrl,
      bannerUrl,
      videoUrl,
      category,
      applicationUrl,
      isEnabled,
      isFeatured,
      displayOrder
    } = req.body;

    if (!name || !applicationUrl) {
      return res.status(400).json({ success: false, message: 'Name and application URL are required.' });
    }

    try { new URL(applicationUrl); } catch {
      return res.status(400).json({ success: false, message: 'Invalid application URL.' });
    }

    const cleanFeatures = Array.isArray(features)
      ? features.map((f) => String(f).trim()).filter(Boolean)
      : [];

    const app = await AppListing.create({
      name: name.trim(),
      description: (description || '').trim(),
      about: (about || '').trim(),
      features: cleanFeatures,
      iconUrl: iconUrl || '',
      bannerUrl: bannerUrl || '',
      videoUrl: videoUrl || '',
      category: (category || 'General').trim(),
      applicationUrl: applicationUrl.trim(),
      isEnabled: isEnabled !== false,
      isFeatured: !!isFeatured,
      displayOrder: Number(displayOrder) || 0
    });

    return res.status(201).json({ success: true, app });
  } catch (err) {
    console.error('[exploreApps] createApp:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ───────────── PUT /api/admin/apps/:id ─────────────
const updateApp = async (req, res) => {
  try {
    const app = await AppListing.findById(req.params.id);
    if (!app) return res.status(404).json({ success: false, message: 'App not found.' });

    const {
      name,
      description,
      about,
      features,
      iconUrl,
      bannerUrl,
      videoUrl,
      category,
      applicationUrl,
      isEnabled,
      isFeatured,
      displayOrder
    } = req.body;

    if (applicationUrl) {
      try { new URL(applicationUrl); } catch {
        return res.status(400).json({ success: false, message: 'Invalid application URL.' });
      }
      app.applicationUrl = applicationUrl.trim();
    }

    if (name !== undefined) app.name = name.trim();
    if (description !== undefined) app.description = description.trim();
    if (about !== undefined) app.about = about.trim();
    if (Array.isArray(features)) {
      app.features = features.map((f) => String(f).trim()).filter(Boolean);
    }
    if (iconUrl !== undefined) app.iconUrl = iconUrl;
    if (bannerUrl !== undefined) app.bannerUrl = bannerUrl;
    if (videoUrl !== undefined) app.videoUrl = videoUrl;
    if (category !== undefined) app.category = category.trim();
    if (isEnabled !== undefined) app.isEnabled = !!isEnabled;
    if (isFeatured !== undefined) app.isFeatured = !!isFeatured;
    if (displayOrder !== undefined) app.displayOrder = Number(displayOrder) || 0;

    await app.save();
    return res.json({ success: true, app });
  } catch (err) {
    console.error('[exploreApps] updateApp:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ───────────── DELETE /api/admin/apps/:id ─────────────
const deleteApp = async (req, res) => {
  try {
    const app = await AppListing.findByIdAndDelete(req.params.id);
    if (!app) return res.status(404).json({ success: false, message: 'App not found.' });
    return res.json({ success: true, message: 'Application deleted.' });
  } catch (err) {
    console.error('[exploreApps] deleteApp:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ───────────── PUT /api/admin/apps/reorder ─────────────
const reorderApps = async (req, res) => {
  try {
    const { order } = req.body;
    if (!Array.isArray(order)) {
      return res.status(400).json({ success: false, message: 'order must be an array.' });
    }
    const ops = order.map(({ id, displayOrder }) =>
      AppListing.findByIdAndUpdate(id, { displayOrder: Number(displayOrder) || 0 })
    );
    await Promise.all(ops);
    return res.json({ success: true });
  } catch (err) {
    console.error('[exploreApps] reorderApps:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ───────────── POST /api/explore-apps/:id/like ─────────────
const toggleAppLike = async (req, res) => {
  try {
    const app = await AppListing.findOne({ _id: req.params.id, ...APPROVED_APP_FILTER });
    if (!app) return res.status(404).json({ success: false, message: 'App not found.' });

    const uid = req.user._id.toString();
    const idx = (app.likes || []).findIndex((id) => id.toString() === uid);
    if (idx >= 0) {
      app.likes.splice(idx, 1);
    } else {
      app.likes.push(req.user._id);
    }
    await app.save();
    return res.json({ success: true, likes: app.likes });
  } catch (err) {
    console.error('[exploreApps] toggleAppLike:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ───────────── POST /api/explore-apps/:id/react ─────────────
const reactToApp = async (req, res) => {
  try {
    const { emoji } = req.body;
    if (!emoji || typeof emoji !== 'string' || emoji.trim().length > 16) {
      return res.status(400).json({ success: false, message: 'Valid emoji required.' });
    }
    const app = await AppListing.findOne({ _id: req.params.id, isEnabled: true });
    if (!app) return res.status(404).json({ success: false, message: 'App not found.' });

    const uid = req.user._id.toString();
    const cleanEmoji = emoji.trim();
    const existingIdx = (app.reactions || []).findIndex((r) => r.userId.toString() === uid);
    if (existingIdx >= 0) {
      if (app.reactions[existingIdx].emoji === cleanEmoji) {
        app.reactions.splice(existingIdx, 1); // toggle off same emoji
      } else {
        app.reactions[existingIdx].emoji = cleanEmoji;
      }
    } else {
      app.reactions.push({ userId: req.user._id, emoji: cleanEmoji });
    }
    await app.save();
    return res.json({ success: true, reactions: app.reactions });
  } catch (err) {
    console.error('[exploreApps] reactToApp:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ───────────── POST /api/explore-apps/:id/comments ─────────────
const addAppComment = async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || !text.trim()) {
      return res.status(400).json({ success: false, message: 'Comment text is required.' });
    }
    const app = await AppListing.findOne({ _id: req.params.id, ...APPROVED_APP_FILTER });
    if (!app) return res.status(404).json({ success: false, message: 'App not found.' });

    app.comments.push({
      userId: req.user._id,
      username: req.user.username || '',
      displayName: req.user.nickname || req.user.username || 'User',
      avatar: req.user.avatar || '',
      text: text.trim().slice(0, 500)
    });
    await app.save();
    return res.status(201).json({ success: true, comments: app.comments });
  } catch (err) {
    console.error('[exploreApps] addAppComment:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ───────────── DELETE /api/explore-apps/:id/comments/:commentId ─────────────
const deleteAppComment = async (req, res) => {
  try {
    const app = await AppListing.findById(req.params.id);
    if (!app) return res.status(404).json({ success: false, message: 'App not found.' });

    const comment = app.comments.id(req.params.commentId);
    if (!comment) return res.status(404).json({ success: false, message: 'Comment not found.' });

    const isOwner = comment.userId.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Not authorized to delete this comment.' });
    }

    comment.deleteOne();
    await app.save();
    return res.json({ success: true, comments: app.comments });
  } catch (err) {
    console.error('[exploreApps] deleteAppComment:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ───────────── POST /api/explore-apps/:id/bug-report ─────────────
const submitAppBugReport = async (req, res) => {
  try {
    const { title, description } = req.body;
    if (!title || !title.trim() || !description || !description.trim()) {
      return res.status(400).json({ success: false, message: 'Bug title and description are required.' });
    }

    const app = await AppListing.findOne({ _id: req.params.id, isEnabled: true });
    if (!app) return res.status(404).json({ success: false, message: 'App not found.' });

    app.bugReports.push({
      userId: req.user._id,
      username: req.user.username || '',
      displayName: req.user.nickname || req.user.username || 'User',
      title: title.trim().slice(0, 120),
      description: description.trim().slice(0, 1000),
      status: 'open'
    });
    await app.save();

    return res.status(201).json({
      success: true,
      message: 'Bug report sent to the developer.',
      bugReports: app.bugReports
    });
  } catch (err) {
    console.error('[exploreApps] submitAppBugReport:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ───────────── PUT /api/explore-apps/:id/bug-reports/:reportId ─────────────
const updateAppBugReport = async (req, res) => {
  try {
    const app = await AppListing.findById(req.params.id);
    if (!app) return res.status(404).json({ success: false, message: 'App not found.' });

    const isOwner = app.createdBy?.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Only the app developer or admin can update bug reports.' });
    }

    const report = app.bugReports.id(req.params.reportId);
    if (!report) return res.status(404).json({ success: false, message: 'Bug report not found.' });

    const { status, developerNote } = req.body;
    if (status && ['open', 'in_progress', 'resolved'].includes(status)) {
      report.status = status;
    }
    if (developerNote !== undefined) {
      report.developerNote = String(developerNote).trim().slice(0, 500);
    }
    await app.save();

    return res.json({ success: true, bugReports: app.bugReports });
  } catch (err) {
    console.error('[exploreApps] updateAppBugReport:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ───────────── DELETE /api/explore-apps/:id/bug-reports/:reportId ─────────────
const deleteAppBugReport = async (req, res) => {
  try {
    const app = await AppListing.findById(req.params.id);
    if (!app) return res.status(404).json({ success: false, message: 'App not found.' });

    const isOwner = app.createdBy?.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Only the app developer or admin can delete bug reports.' });
    }

    const report = app.bugReports.id(req.params.reportId);
    if (!report) return res.status(404).json({ success: false, message: 'Bug report not found.' });

    report.deleteOne();
    await app.save();
    return res.json({ success: true, bugReports: app.bugReports });
  } catch (err) {
    console.error('[exploreApps] deleteAppBugReport:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ───────────── DELETE /api/admin/apps/:id/bug-reports ─────────────
const clearAppBugReports = async (req, res) => {
  try {
    const app = await AppListing.findById(req.params.id);
    if (!app) return res.status(404).json({ success: false, message: 'App not found.' });

    const onlyResolved = req.query.status === 'resolved';
    if (onlyResolved) {
      app.bugReports = (app.bugReports || []).filter((r) => r.status !== 'resolved');
    } else {
      app.bugReports = [];
    }
    await app.save();
    return res.json({ success: true, bugReports: app.bugReports });
  } catch (err) {
    console.error('[exploreApps] clearAppBugReports:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ───────────── DELETE /api/admin/developers/:userId ─────────────
const deleteDeveloperRequest = async (req, res) => {
  try {
    const target = await User.findById(req.params.userId);
    if (!target) return res.status(404).json({ success: false, message: 'User not found.' });

    target.developerAccess = {
      status: 'none',
      enabled: false,
      requestedAt: null,
      reviewedAt: null,
      reviewedBy: null,
      reason: '',
      organization: '',
      portfolioUrl: '',
      rejectionReason: ''
    };
    await target.save();
    return res.json({ success: true, message: 'Developer record cleared.' });
  } catch (err) {
    console.error('[exploreApps] deleteDeveloperRequest:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// ═══════════════════════════════════════════════════════════════════════════
// DEVELOPER MODE & ADMIN VERIFICATION
// ═══════════════════════════════════════════════════════════════════════════

const requireVerifiedDeveloper = (req, res, next) => {
  const dev = req.user?.developerAccess;
  const isAdmin = req.user?.role === 'admin';
  if (isAdmin || (dev?.status === 'approved' && dev?.enabled === true)) {
    return next();
  }
  return res.status(403).json({
    success: false,
    message:
      dev?.status === 'approved'
        ? 'Developer Mode is turned off. Enable it in Settings → Developer Option.'
        : 'Developer verification from Admin Panel is required to manage apps.'
  });
};

// GET /api/explore-apps/developer/status
const getDeveloperStatus = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('developerAccess role').lean();
    const dev = user?.developerAccess || { status: 'none', enabled: false };
    if (user?.role === 'admin') {
      return res.json({
        success: true,
        developerAccess: {
          ...dev,
          status: 'approved',
          enabled: dev.enabled !== false
        }
      });
    }
    return res.json({
      success: true,
      developerAccess: dev
    });
  } catch (err) {
    console.error('[exploreApps] getDeveloperStatus:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// POST /api/explore-apps/developer/request
const requestDeveloperAccess = async (req, res) => {
  try {
    const { reason, organization, portfolioUrl } = req.body;
    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ success: false, message: 'Please describe why you want Developer access.' });
    }
    if (portfolioUrl && String(portfolioUrl).trim()) {
      try { new URL(String(portfolioUrl).trim()); } catch {
        return res.status(400).json({ success: false, message: 'Invalid portfolio/website URL.' });
      }
    }

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

    if (user.developerAccess?.status === 'approved') {
      return res.status(400).json({ success: false, message: 'Your developer account is already verified.' });
    }
    if (user.developerAccess?.status === 'pending') {
      return res.status(400).json({ success: false, message: 'Your verification request is already pending admin review.' });
    }

    user.developerAccess = {
      status: 'pending',
      enabled: false,
      requestedAt: new Date(),
      reviewedAt: null,
      reviewedBy: null,
      reason: String(reason).trim().slice(0, 500),
      organization: String(organization || '').trim().slice(0, 120),
      portfolioUrl: String(portfolioUrl || '').trim().slice(0, 300),
      rejectionReason: ''
    };
    await user.save();

    return res.json({
      success: true,
      message: 'Developer verification request submitted for admin approval.',
      developerAccess: user.developerAccess
    });
  } catch (err) {
    console.error('[exploreApps] requestDeveloperAccess:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// PUT /api/explore-apps/developer/toggle
const toggleDeveloperMode = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

    if (user.developerAccess?.status !== 'approved' && user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Admin verification is required before enabling Developer Mode.'
      });
    }

    if (!user.developerAccess) user.developerAccess = {};
    if (user.role === 'admin') {
      user.developerAccess.status = 'approved';
    }
    const nextEnabled =
      typeof req.body.enabled === 'boolean' ? req.body.enabled : !user.developerAccess?.enabled;
    user.developerAccess.enabled = nextEnabled;
    await user.save();

    return res.json({
      success: true,
      developerAccess: user.developerAccess
    });
  } catch (err) {
    console.error('[exploreApps] toggleDeveloperMode:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// GET /api/explore-apps/developer/my-apps
const getMyDeveloperApps = async (req, res) => {
  try {
    const apps = await AppListing.find({ createdBy: req.user._id })
      .sort({ createdAt: -1 })
      .lean();
    return res.json({ success: true, apps });
  } catch (err) {
    console.error('[exploreApps] getMyDeveloperApps:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// POST /api/explore-apps/developer/my-apps
const createDeveloperApp = async (req, res) => {
  try {
    const {
      name,
      description,
      about,
      features,
      iconUrl,
      bannerUrl,
      videoUrl,
      category,
      applicationUrl,
      isEnabled
    } = req.body;

    if (!name || !applicationUrl) {
      return res.status(400).json({ success: false, message: 'Name and application URL are required.' });
    }
    try { new URL(applicationUrl); } catch {
      return res.status(400).json({ success: false, message: 'Invalid application URL.' });
    }

    const cleanFeatures = Array.isArray(features)
      ? features.map((f) => String(f).trim()).filter(Boolean)
      : [];

    const app = await AppListing.create({
      name: name.trim(),
      description: (description || '').trim(),
      about: (about || '').trim(),
      features: cleanFeatures,
      iconUrl: iconUrl || '',
      bannerUrl: bannerUrl || '',
      videoUrl: videoUrl || '',
      category: (category || 'General').trim(),
      applicationUrl: applicationUrl.trim(),
      isEnabled: isEnabled !== false,
      isFeatured: false,
      displayOrder: 0,
      approvalStatus: req.user.role === 'admin' ? 'approved' : 'pending',
      approvalNote: '',
      createdBy: req.user._id
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('explore_apps:updated', {
        appId: app._id.toString(),
        approvalStatus: app.approvalStatus,
        createdBy: app.createdBy?.toString()
      });
      if (app.approvalStatus === 'pending') {
        require('../utils/adminNotify').notifyAdminPanels(io, { area: 'explore-apps', message: `New app submitted: ${app.name}` });
      }
    }

    return res.status(201).json({
      success: true,
      app,
      message: req.user.role === 'admin'
        ? 'App published.'
        : 'App submitted for admin approval. It will be visible to all users once approved.'
    });
  } catch (err) {
    console.error('[exploreApps] createDeveloperApp:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// PUT /api/explore-apps/developer/my-apps/:id
const updateDeveloperApp = async (req, res) => {
  try {
    const app = await AppListing.findById(req.params.id);
    if (!app) return res.status(404).json({ success: false, message: 'App not found.' });

    if (app.createdBy?.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'You can only edit your own apps.' });
    }

    const {
      name,
      description,
      about,
      features,
      iconUrl,
      bannerUrl,
      videoUrl,
      category,
      applicationUrl,
      isEnabled
    } = req.body;

    if (applicationUrl) {
      try { new URL(applicationUrl); } catch {
        return res.status(400).json({ success: false, message: 'Invalid application URL.' });
      }
      app.applicationUrl = applicationUrl.trim();
    }

    if (name !== undefined) app.name = name.trim();
    if (description !== undefined) app.description = description.trim();
    if (about !== undefined) app.about = about.trim();
    if (Array.isArray(features)) {
      app.features = features.map((f) => String(f).trim()).filter(Boolean);
    }
    if (iconUrl !== undefined) app.iconUrl = iconUrl;
    if (bannerUrl !== undefined) app.bannerUrl = bannerUrl;
    if (videoUrl !== undefined) app.videoUrl = videoUrl;
    if (category !== undefined) app.category = category.trim();
    if (isEnabled !== undefined) app.isEnabled = !!isEnabled;
    if (app.approvalStatus === 'rejected' && req.user.role !== 'admin') {
      app.approvalStatus = 'pending';
      app.approvalNote = '';
    }

    await app.save();
    const io = req.app.get('io');
    if (io) {
      io.emit('explore_apps:updated', {
        appId: app._id.toString(),
        approvalStatus: app.approvalStatus,
        createdBy: app.createdBy?.toString()
      });
      if (app.approvalStatus === 'pending') {
        require('../utils/adminNotify').notifyAdminPanels(io, { area: 'explore-apps', message: `New app submitted: ${app.name}` });
      }
    }
    return res.json({ success: true, app });
  } catch (err) {
    console.error('[exploreApps] updateDeveloperApp:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// DELETE /api/explore-apps/developer/my-apps/:id
const deleteDeveloperApp = async (req, res) => {
  try {
    const app = await AppListing.findById(req.params.id);
    if (!app) return res.status(404).json({ success: false, message: 'App not found.' });

    if (app.createdBy?.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'You can only delete your own apps.' });
    }

    await app.deleteOne();
    const io = req.app.get('io');
    if (io) {
      io.emit('explore_apps:updated', { appId: req.params.id, deleted: true });
    }
    return res.json({ success: true, message: 'Application deleted.' });
  } catch (err) {
    console.error('[exploreApps] deleteDeveloperApp:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// GET /api/admin/developers
const getDeveloperRequests = async (req, res) => {
  try {
    const requests = await User.find({
      'developerAccess.status': { $in: ['pending', 'approved', 'rejected', 'revoked'] }
    })
      .select('username nickname email avatar developerAccess createdAt')
      .sort({ 'developerAccess.requestedAt': -1 })
      .lean();
    return res.json({ success: true, requests });
  } catch (err) {
    console.error('[exploreApps] getDeveloperRequests:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// PUT /api/admin/developers/:userId/review
const reviewDeveloperRequest = async (req, res) => {
  try {
    const { action, rejectionReason } = req.body;
    if (!['approve', 'reject', 'revoke'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Invalid action. Use approve, reject, or revoke.' });
    }

    const target = await User.findById(req.params.userId);
    if (!target) return res.status(404).json({ success: false, message: 'User not found.' });

    if (!target.developerAccess) target.developerAccess = {};

    if (action === 'approve') {
      target.developerAccess.status = 'approved';
      target.developerAccess.enabled = true;
      target.developerAccess.rejectionReason = '';
    } else if (action === 'reject') {
      target.developerAccess.status = 'rejected';
      target.developerAccess.enabled = false;
      target.developerAccess.rejectionReason = String(rejectionReason || 'Verification criteria not met.').trim();
    } else if (action === 'revoke') {
      target.developerAccess.status = 'revoked';
      target.developerAccess.enabled = false;
      target.developerAccess.rejectionReason = String(rejectionReason || 'Developer access revoked by administrator.').trim();
    }

    target.developerAccess.reviewedAt = new Date();
    target.developerAccess.reviewedBy = req.user._id;
    await target.save();

    const io = req.app.get('io');
    if (io) {
      io.to(target._id.toString()).emit('developer:access_updated', {
        developerAccess: target.developerAccess
      });
    }

    return res.json({
      success: true,
      message: `Developer request ${action}d.`,
      user: {
        _id: target._id,
        username: target.username,
        nickname: target.nickname,
        email: target.email,
        avatar: target.avatar,
        developerAccess: target.developerAccess
      }
    });
  } catch (err) {
    console.error('[exploreApps] reviewDeveloperRequest:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// PUT /api/admin/apps/:id/review
const reviewApp = async (req, res) => {
  try {
    const { action, note = '' } = req.body;
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Invalid review action.' });
    }
    const app = await AppListing.findById(req.params.id);
    if (!app) return res.status(404).json({ success: false, message: 'App not found.' });

    app.approvalStatus = action === 'approve' ? 'approved' : 'rejected';
    app.approvalNote = String(note || '').trim();
    app.reviewedBy = req.user._id;
    app.reviewedAt = new Date();
    if (action === 'approve') app.isEnabled = true;

    await app.save();
    const io = req.app.get('io');
    if (io) {
      io.emit('explore_apps:updated', {
        appId: app._id.toString(),
        approvalStatus: app.approvalStatus,
        createdBy: app.createdBy?.toString()
      });
      if (app.approvalStatus === 'pending') {
        require('../utils/adminNotify').notifyAdminPanels(io, { area: 'explore-apps', message: `New app submitted: ${app.name}` });
      }
    }
    return res.json({
      success: true,
      app,
      message: `App ${action === 'approve' ? 'approved and published' : 'rejected'}.`
    });
  } catch (err) {
    console.error('[exploreApps] reviewApp:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

module.exports = {
  getPublicApps,
  getAdminApps,
  createApp,
  updateApp,
  reviewApp,
  deleteApp,
  reorderApps,
  toggleAppLike,
  reactToApp,
  addAppComment,
  deleteAppComment,
  submitAppBugReport,
  updateAppBugReport,
  deleteAppBugReport,
  clearAppBugReports,
  deleteDeveloperRequest,
  requireVerifiedDeveloper,
  getDeveloperStatus,
  requestDeveloperAccess,
  toggleDeveloperMode,
  getMyDeveloperApps,
  createDeveloperApp,
  updateDeveloperApp,
  deleteDeveloperApp,
  getDeveloperRequests,
  reviewDeveloperRequest
};
