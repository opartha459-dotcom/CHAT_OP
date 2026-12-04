const express = require('express');
const router = express.Router();
const { protect } = require('../middlewares/auth');
const { enforceMaintenance } = require('../middlewares/maintenanceGuard');
const {
  sendFriendRequest,
  acceptFriendRequest,
  declineFriendRequest,
  cancelFriendRequest,
  getIncomingRequests,
  getOutgoingRequests,
  getRequestCounts
} = require('../controllers/friendRequestController');

router.use(protect, enforceMaintenance());

router.get('/requests/counts', getRequestCounts);
router.get('/requests/incoming', getIncomingRequests);
router.get('/requests/outgoing', getOutgoingRequests);

router.post('/request/:userId', sendFriendRequest);
router.post('/accept/:id', acceptFriendRequest);
router.post('/decline/:id', declineFriendRequest);
router.post('/cancel/:id', cancelFriendRequest);
router.delete('/request/:id', cancelFriendRequest);

module.exports = router;
