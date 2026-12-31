const express = require('express');
const router = express.Router();
const {
  getDashboardStats,
  getAnalytics,
  getUsers,
  getUserDetails,
  bulkManageUserItems,
  deleteUser,
  banUser,
  unbanUser,
  updateUserRole,
  updateUserAdmin,
  getReports,
  resolveReport,
  getAuditLogs,
  deleteAuditLogs,
  getAllChats,
  getChatMessages,
  deleteChat,
  deleteAdminMessage,
  getDatabaseStatus,
  getSystemSettings,
  updateSystemSettings,
  updateSystemTheme,
  getLandingConfig,
  updateLandingConfig,
  getAdminContact,
  updateAdminContact,
  getStorageMetrics,
  runStorageCleanup,
  getRecoveryRequests,
  resolveRecoveryRequest,
  resolveDataItem,
  deleteRecoveryRequests,
  getVerificationCodes,
  sendVerificationCode,
  generateVerificationCode,
  revokeVerificationCode,
  deleteVerificationCodes,
  runManualRetention,
  getTrashAccounts,
  restoreTrashAccount,
  purgeTrashAccount,
  purgeExpiredTrashAccounts,
  getMaintenanceSchedules,
  createMaintenanceSchedule,
  updateMaintenanceSchedule,
  activateMaintenanceSchedule,
  endMaintenanceSchedule,
  cancelMaintenanceSchedule,
  deleteMaintenanceHistory,
  deleteSingleMaintenance,
  getAdminStories,
  getStorageConfig,
  updateStorageConfig,
  testStorageProvider,
  getAdminPlatformMedia,
  getTrashEntities,
  restoreTrashEntity,
  purgeTrashEntity,
  getEntityDataRequests,
  resolveEntityDataRequest,
  getVerificationAutomationRules,
  updateVerificationAutomationRules,
  getAdminStoryReplies,
  createAdminStory,
  updateAdminStory,
  deleteAdminStory,
  getAllStoriesAdmin,
  deleteAnyStoryAdmin,
  restoreStoryAdmin,
  bulkDeleteStoriesAdmin,
  getAdminMentions,
  markAdminMentionRead,
  deleteAdminMention,
  toggleAdminStoryPoll,
  getOfficialConversationMessages,
  sendOfficialReply,
  deleteAdminConversation,
  getAdminNotificationSummary,
  getOfficialData,
  updateOfficialData,
  bulkUserAction
} = require('../controllers/adminController');
const {
  getPermissionCatalog,
  getRoles,
  getRoleById,
  createRole,
  updateRole,
  duplicateRole,
  deleteRole,
  assignCustomRoleToUser,
  assignDirectPermissionsToUser
} = require('../controllers/roleController');
const {
  getAdminBusinesses,
  getAdminBusinessFullDetails,
  updateAdminBusinessStatus,
  getBusinessAccessRequests,
  reviewBusinessAccessRequest
} = require('../controllers/businessAdminController');
const { protect } = require('../middlewares/auth');
const {
  requireAdmin,
  requireSuperAdmin,
  requireSuperAdminOrRolesManager,
  requirePermission,
  requireAnyPermission
} = require('../middlewares/adminAuth');
const upload = require('../middlewares/upload');
const { uploadFile } = require('../controllers/userController');
const { enforceFeatureFlag } = require('../middlewares/featureGuard');
const {
  getAdminApps,
  createApp,
  updateApp,
  reviewApp,
  deleteApp,
  reorderApps,
  getDeveloperRequests,
  reviewDeveloperRequest,
  clearAppBugReports,
  deleteDeveloperRequest
} = require('../controllers/exploreAppsController');

router.use(protect);
router.use(requireAdmin);

// RBAC: Role & Permission Management
// Super Admin always has access; roles.manage holders get delegated access
router.get('/permissions', requireSuperAdminOrRolesManager, getPermissionCatalog);
router.get('/roles', requireSuperAdminOrRolesManager, getRoles);
router.get('/roles/:id', requireSuperAdminOrRolesManager, getRoleById);
router.post('/roles', requireSuperAdminOrRolesManager, createRole);
router.put('/roles/:id', requireSuperAdminOrRolesManager, updateRole);
router.post('/roles/:id/duplicate', requireSuperAdminOrRolesManager, duplicateRole);
router.delete('/roles/:id', requireSuperAdmin, deleteRole); // delete still super-admin only
router.put('/users/:id/custom-role', requireSuperAdminOrRolesManager, assignCustomRoleToUser);
router.put('/users/:id/direct-permissions', requireSuperAdminOrRolesManager, assignDirectPermissionsToUser);

// Overview & Analytics
router.get('/notifications/summary', getAdminNotificationSummary);
router.get('/stats', requirePermission('analytics.view'), getDashboardStats);
router.get('/analytics', requirePermission('analytics.view'), getAnalytics);

// User Management
router.get('/users', requirePermission('users.view'), getUsers);
router.get('/users/:id/details', requirePermission('users.view'), getUserDetails);
router.post('/users/:id/bulk-items', requireAnyPermission(['users.edit', 'statuses.delete']), bulkManageUserItems);
router.post('/users/bulk-action', requireAnyPermission(['users.ban', 'users.unban', 'users.edit', 'users.delete']), bulkUserAction);
router.put('/users/:id', requirePermission('users.edit'), updateUserAdmin);
router.delete('/users/:id', requirePermission('users.delete'), deleteUser);
router.post('/users/:id/ban', requirePermission('users.ban'), banUser);
router.post('/users/:id/unban', requirePermission('users.unban'), unbanUser);
router.post('/users/:id/role', requireSuperAdmin, updateUserRole);

// Reports & Audit Logs
router.get('/reports', requirePermission('reports.view'), getReports);
router.post('/reports/:id/resolve', requirePermission('reports.resolve'), resolveReport);
router.get('/audit-logs', requirePermission('audit.view'), getAuditLogs);
router.delete('/audit-logs', requireSuperAdmin, deleteAuditLogs);

// System & Database Management
router.get('/database/status', requireAnyPermission(['database.view', 'analytics.view']), getDatabaseStatus);
router.post('/retention/run', requirePermission('database.cleanup'), runManualRetention);
router.get('/trash/accounts', requirePermission('users.manage_deletion_requests'), getTrashAccounts);
router.post('/trash/restore/:id', requirePermission('users.manage_deletion_requests'), restoreTrashAccount);
router.delete('/trash/purge/:id', requirePermission('users.manage_deletion_requests'), purgeTrashAccount);
router.post('/trash/purge-expired', requirePermission('users.manage_deletion_requests'), purgeExpiredTrashAccounts);
router.get('/trash/entities', requirePermission('users.manage_deletion_requests'), getTrashEntities);
router.post('/trash/entities/:entityType/:id/restore', requirePermission('users.manage_deletion_requests'), restoreTrashEntity);
router.delete('/trash/entities/:entityType/:id/purge', requirePermission('users.manage_deletion_requests'), purgeTrashEntity);
router.get('/entity-data-requests', requirePermission('recoveries.view'), getEntityDataRequests);
router.post('/entity-data-requests/:id/resolve', requirePermission('recoveries.resolve'), resolveEntityDataRequest);
router.get('/storage/metrics', requirePermission('database.view'), getStorageMetrics);
router.post('/storage/cleanup', requirePermission('database.cleanup'), runStorageCleanup);
router.get('/settings', requireAnyPermission(['system.manage_settings', 'system.manage_features']), getSystemSettings);
router.put('/settings', requireAnyPermission(['system.manage_settings', 'system.manage_features']), updateSystemSettings);
router.put('/theme', requirePermission('system.manage_theme'), updateSystemTheme);
router.get('/landing', requirePermission('system.manage_landing'), getLandingConfig);
router.put('/landing', requirePermission('system.manage_landing'), updateLandingConfig);
router.get('/contact', requirePermission('system.manage_settings'), getAdminContact);
router.put('/contact', requirePermission('system.manage_settings'), updateAdminContact);
router.get('/official-data', requirePermission('system.manage_settings'), getOfficialData);
router.put('/official-data', requirePermission('system.manage_settings'), updateOfficialData);
router.post('/upload', enforceFeatureFlag('imageUploadEnabled', 'Image Upload'), requireAnyPermission(['statuses.create', 'statuses.edit', 'system.manage_landing', 'system.manage_settings']), upload.single('file'), uploadFile);

// Explore Apps & Developer Verification Management
router.get('/apps', requirePermission('system.manage_settings'), getAdminApps);
router.post('/apps', requirePermission('system.manage_settings'), createApp);
router.put('/apps/reorder', requirePermission('system.manage_settings'), reorderApps);
router.put('/apps/:id', requirePermission('system.manage_settings'), updateApp);
router.put('/apps/:id/review', requirePermission('system.manage_settings'), reviewApp);
router.delete('/apps/:id', requirePermission('system.manage_settings'), deleteApp);
router.delete('/apps/:id/bug-reports', requirePermission('system.manage_settings'), clearAppBugReports);
router.get('/developers', requireAnyPermission(['system.manage_settings', 'users.view']), getDeveloperRequests);
router.put('/developers/:userId/review', requireAnyPermission(['system.manage_settings', 'users.edit']), reviewDeveloperRequest);
router.delete('/developers/:userId', requireAnyPermission(['system.manage_settings', 'users.edit']), deleteDeveloperRequest);

// Super Admin Business Management Controls
router.get('/businesses', requirePermission('system.manage_settings'), getAdminBusinesses);
router.get('/businesses/:id/full-details', requirePermission('system.manage_settings'), getAdminBusinessFullDetails);
router.put('/businesses/:id/status', requirePermission('system.manage_settings'), updateAdminBusinessStatus);
router.get('/business-access/requests', requireAnyPermission(['system.manage_settings', 'users.view']), getBusinessAccessRequests);
router.put('/business-access/:userId/review', requireAnyPermission(['system.manage_settings', 'users.edit']), reviewBusinessAccessRequest);

// Scheduled Maintenance Management
router.get('/storage/config', requirePermission('system.manage_settings'), getStorageConfig);
router.put('/storage/config', requirePermission('system.manage_settings'), updateStorageConfig);
router.post('/storage/test', requirePermission('system.manage_settings'), testStorageProvider);
router.get('/media', requirePermission('database.view'), getAdminPlatformMedia);

router.get('/maintenance', requirePermission('system.manage_maintenance'), getMaintenanceSchedules);
router.post('/maintenance', requirePermission('system.manage_maintenance'), createMaintenanceSchedule);
router.put('/maintenance/:id', requirePermission('system.manage_maintenance'), updateMaintenanceSchedule);
router.post('/maintenance/:id/activate', requirePermission('system.manage_maintenance'), activateMaintenanceSchedule);
router.post('/maintenance/:id/end', requirePermission('system.manage_maintenance'), endMaintenanceSchedule);
router.delete('/maintenance/history', requirePermission('system.manage_maintenance'), deleteMaintenanceHistory);
router.delete('/maintenance/:id/permanent', requirePermission('system.manage_maintenance'), deleteSingleMaintenance);
router.delete('/maintenance/:id', requirePermission('system.manage_maintenance'), cancelMaintenanceSchedule);
router.get('/recoveries', requirePermission('recoveries.view'), getRecoveryRequests);
router.post('/recoveries/:id/resolve', requirePermission('recoveries.resolve'), resolveRecoveryRequest);
router.post('/recoveries/:id/items/:itemKey/resolve', requirePermission('recoveries.resolve'), resolveDataItem);
router.delete('/recoveries', requirePermission('recoveries.resolve'), deleteRecoveryRequests);

// Verification Codes (Manual Admin Dispatch & Generation)
router.get('/verification-codes', requirePermission('codes.view'), getVerificationCodes);
router.get('/verification-codes/automation', requirePermission('codes.view'), getVerificationAutomationRules);
router.put('/verification-codes/automation', requirePermission('codes.generate'), updateVerificationAutomationRules);
router.post('/verification-codes/generate', requirePermission('codes.generate'), generateVerificationCode);
router.post('/verification-codes/:id/send', requirePermission('codes.generate'), sendVerificationCode);
router.post('/verification-codes/:id/revoke', requirePermission('codes.revoke'), revokeVerificationCode);
router.delete('/verification-codes', requirePermission('codes.revoke'), deleteVerificationCodes);

// Platform Chat Monitoring & Moderation
router.get('/chats', requirePermission('chats.view'), getAllChats);
router.get('/chats/:id/messages', requirePermission('chats.view'), getChatMessages);
router.delete('/chats/:id', requirePermission('chats.delete'), deleteChat);
router.delete('/messages/:id', requirePermission('chats.moderate_messages'), deleteAdminMessage);

// Official PulseChat Stories & Replies
router.get('/stories', requirePermission('statuses.view'), getAdminStories);
router.get('/stories/replies', requirePermission('statuses.view'), getAdminStoryReplies);
router.get('/stories/replies/conversation/:userId', requirePermission('statuses.view'), getOfficialConversationMessages);
router.post('/stories/replies/send', requirePermission('statuses.reply'), sendOfficialReply);
router.delete('/stories/replies/conversation/:id', requirePermission('statuses.delete'), deleteAdminConversation);
router.post('/stories', requirePermission('statuses.create'), createAdminStory);
router.put('/stories/:id', requirePermission('statuses.edit'), updateAdminStory);
router.delete('/stories/:id', requirePermission('statuses.delete'), deleteAdminStory);
router.get('/all-stories', requirePermission('statuses.view'), getAllStoriesAdmin);
router.delete('/all-stories/:scope/:id', requirePermission('statuses.delete'), deleteAnyStoryAdmin);
router.post('/all-stories/:scope/:id/restore', requirePermission('statuses.edit'), restoreStoryAdmin);
router.post('/all-stories/bulk-delete', requirePermission('statuses.delete'), bulkDeleteStoriesAdmin);
router.get('/mentions', requirePermission('statuses.view'), getAdminMentions);
router.post('/mentions/:id/read', requirePermission('statuses.view'), markAdminMentionRead);
router.delete('/mentions/:id', requirePermission('statuses.delete'), deleteAdminMention);
router.post('/stories/:id/poll/close', requirePermission('statuses.edit'), toggleAdminStoryPoll);

module.exports = router;
