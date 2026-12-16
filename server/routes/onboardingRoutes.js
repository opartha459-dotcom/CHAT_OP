const express = require('express');
const router = express.Router();
const { protect } = require('../middlewares/auth');
const { requireAnyPermission } = require('../middlewares/adminAuth');
const {
  getMyOnboarding,
  saveMyOnboarding,
  getAdminOnboardingFields,
  createAdminOnboardingField,
  updateAdminOnboardingField,
  deleteAdminOnboardingField,
  getAdminUserOnboarding,
  setAdminUserOnboardingOverride
} = require('../controllers/onboardingController');

router.use(protect);

// User progressive onboarding routes
router.get('/me', getMyOnboarding);
router.put('/me', saveMyOnboarding);

// Admin onboarding configuration & per-user enforcement routes
router.get('/admin/fields', requireAnyPermission(['system.manage_settings', 'users.view']), getAdminOnboardingFields);
router.post('/admin/fields', requireAnyPermission(['system.manage_settings', 'users.edit']), createAdminOnboardingField);
router.put('/admin/fields/:id', requireAnyPermission(['system.manage_settings', 'users.edit']), updateAdminOnboardingField);
router.delete('/admin/fields/:id', requireAnyPermission(['system.manage_settings', 'users.edit']), deleteAdminOnboardingField);
router.get('/admin/users/:userId', requireAnyPermission(['system.manage_settings', 'users.view']), getAdminUserOnboarding);
router.put('/admin/users/:userId/override', requireAnyPermission(['system.manage_settings', 'users.edit']), setAdminUserOnboardingOverride);

module.exports = router;
