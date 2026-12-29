const express = require('express');
const router = express.Router();
const {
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
} = require('../controllers/userController');
const { protect } = require('../middlewares/auth');
const { checkFeature } = require('../middlewares/checkFeature');
const upload = require('../middlewares/upload');

router.get('/push-key', getPushPublicKey);
router.post('/push-subscribe', protect, subscribePush);
router.post('/push-unsubscribe', protect, unsubscribePush);
router.get('/call/:callId', protect, getCallInfo);
router.post('/call/:callId/decline', protect, declineCall);
router.post('/call/:callId/answer', protect, answerCall);

const multer = require('multer');

router.get('/search', protect, searchUsers);
router.get('/mentions/search', protect, searchMentionUsers);
router.get('/mentions', protect, getMyMentions);
router.post('/mentions/:id/read', protect, markMentionRead);
router.get('/blocked', protect, getBlockedUsers);
router.get('/sessions', protect, getActiveSessions);
router.delete('/sessions/others', protect, revokeOtherSessions);
router.delete('/sessions/:id', protect, revokeSession);

// Upload with multer error handler so size/type rejections return clean JSON
router.post(
  '/upload',
  protect,
  checkFeature('fileSharing'),
  (req, res, next) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          const msg = err.code === 'LIMIT_FILE_SIZE'
            ? 'File is too large. Maximum size is 50 MB.'
            : err.message || 'File upload error.';
          return res.status(400).json({ success: false, message: msg });
        }
        // fileFilter rejection or other error
        return res.status(400).json({ success: false, message: err.message || 'Unsupported file type.' });
      }
      next();
    });
  },
  uploadFile
);
router.get('/my-media', protect, getMyMedia);
router.put('/profile', protect, updateProfile);
router.put('/settings/privacy', protect, updatePrivacySettings);
router.put('/settings/chat', protect, updateChatSettings);
const { sendFriendRequest } = require('../controllers/friendRequestController');
router.post('/block/:id', protect, blockUser);
router.post('/unblock/:id', protect, unblockUser);
router.post('/:id/friend-request', protect, sendFriendRequest);
router.get('/:id', protect, getUserProfile);

module.exports = router;
