// server/routes/friendMatchRoutes.js
const express = require('express');
const router = express.Router();
const { protect } = require('../middlewares/auth');
const { enforceMaintenance } = require('../middlewares/maintenanceGuard');
const { enforceFeatureFlag } = require('../middlewares/featureGuard');
const {
  getMyLocation,
  saveMyLocation,
  deleteMyLocation,
  getRecommendations,
  recordMatchAction,
  resetSkippedMatches
} = require('../controllers/friendMatchController');

const friendMatchGuard = enforceFeatureFlag('friendMatchEnabled', 'Friend Match');
const locationGuard = enforceFeatureFlag('locationMatchingEnabled', 'Location Matching');

// All routes require auth + not in maintenance
router.use(protect, enforceMaintenance());

router.get('/location', getMyLocation);
router.put('/location', saveMyLocation);
router.delete('/location/:type', deleteMyLocation);
router.get('/recommendations', friendMatchGuard, locationGuard, getRecommendations);
router.post('/action', friendMatchGuard, recordMatchAction);
router.post('/reset-skipped', friendMatchGuard, resetSkippedMatches);

module.exports = router;
