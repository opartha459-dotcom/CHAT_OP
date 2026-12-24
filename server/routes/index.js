const authRoutes = require('./authRoutes');
const userRoutes = require('./userRoutes');
const chatRoutes = require('./chatRoutes');
const groupRoutes = require('./groupRoutes');
const messageRoutes = require('./messageRoutes');
const reportRoutes = require('./reportRoutes');
const adminRoutes = require('./adminRoutes');
const exportRoutes = require('./exportRoutes');
const announcementRoutes = require('./announcementRoutes');
const statusRoutes = require('./statusRoutes');
const friendMatchRoutes = require('./friendMatchRoutes');
const friendRequestRoutes = require('./friendRequestRoutes');
const exploreAppsRoutes = require('./exploreAppsRoutes');
const businessRoutes = require('./businessRoutes');
const onboardingRoutes = require('./onboardingRoutes');
const { enforceMaintenance } = require('../middlewares/maintenanceGuard');

/**
 * Mounts all PulseChat REST API modules on the Express app.
 * Centralizes route prefixes and module-level guards in one place.
 */
function registerApiRoutes(app, { authLimiter } = {}) {
  app.use('/api/auth', ...(authLimiter ? [authLimiter] : []), authRoutes);
  app.use('/api/users', enforceMaintenance(), userRoutes);
  app.use('/api/chats', enforceMaintenance('chat'), chatRoutes);
  app.use('/api/groups', enforceMaintenance('chat'), groupRoutes);
  app.use('/api/messages', enforceMaintenance('chat'), messageRoutes);
  app.use('/api/reports', enforceMaintenance(), reportRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/export', enforceMaintenance(), exportRoutes);
  app.use('/api/announcements', enforceMaintenance(), announcementRoutes);
  app.use('/api/status', enforceMaintenance('status'), statusRoutes);
  app.use('/api/friend-match', friendMatchRoutes);
  app.use('/api/friends', friendRequestRoutes);
  app.use('/api/explore-apps', exploreAppsRoutes);
  app.use('/api/business', businessRoutes);
  app.use('/api/onboarding', onboardingRoutes);
}

module.exports = { registerApiRoutes };
