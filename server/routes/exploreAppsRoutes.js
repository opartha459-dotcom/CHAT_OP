// server/routes/exploreAppsRoutes.js
const express = require('express');
const router = express.Router();
const { protect } = require('../middlewares/auth');
const { enforceFeatureFlag } = require('../middlewares/featureGuard');
const upload = require('../middlewares/upload');
const { uploadFile } = require('../controllers/userController');
const {
  getPublicApps,
  toggleAppLike,
  reactToApp,
  addAppComment,
  deleteAppComment,
  submitAppBugReport,
  updateAppBugReport,
  deleteAppBugReport,
  requireVerifiedDeveloper,
  getDeveloperStatus,
  requestDeveloperAccess,
  toggleDeveloperMode,
  getMyDeveloperApps,
  createDeveloperApp,
  updateDeveloperApp,
  deleteDeveloperApp
} = require('../controllers/exploreAppsController');

const exploreGuard = enforceFeatureFlag('exploreAppsEnabled', 'Explore Apps');
const devModeGuard = enforceFeatureFlag('developerModeEnabled', 'Developer Mode');

// Public endpoint — no auth required; feature flag enforced
router.get('/', exploreGuard, getPublicApps);

// Authenticated engagement endpoints
router.post('/:id/like', protect, exploreGuard, toggleAppLike);
router.post('/:id/react', protect, exploreGuard, reactToApp);
router.post('/:id/comments', protect, exploreGuard, addAppComment);
router.delete('/:id/comments/:commentId', protect, exploreGuard, deleteAppComment);
router.post('/:id/bug-report', protect, exploreGuard, submitAppBugReport);
router.put('/:id/bug-reports/:reportId', protect, updateAppBugReport);
router.delete('/:id/bug-reports/:reportId', protect, deleteAppBugReport);

// Developer verification & app publishing endpoints
router.get('/developer/status', protect, getDeveloperStatus);
router.post('/developer/request', protect, devModeGuard, requestDeveloperAccess);
router.put('/developer/toggle', protect, devModeGuard, toggleDeveloperMode);
router.get('/developer/my-apps', protect, requireVerifiedDeveloper, getMyDeveloperApps);
router.post('/developer/my-apps', protect, devModeGuard, exploreGuard, requireVerifiedDeveloper, createDeveloperApp);
router.put('/developer/my-apps/:id', protect, devModeGuard, requireVerifiedDeveloper, updateDeveloperApp);
router.delete('/developer/my-apps/:id', protect, devModeGuard, requireVerifiedDeveloper, deleteDeveloperApp);
router.post(
  '/developer/upload',
  protect,
  devModeGuard,
  requireVerifiedDeveloper,
  enforceFeatureFlag('fileSharingEnabled', 'File & Media Uploads'),
  enforceFeatureFlag('imageUploadEnabled', 'Image Upload'),
  upload.single('file'),
  uploadFile
);

module.exports = router;
