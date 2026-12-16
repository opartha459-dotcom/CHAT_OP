const express = require('express');
const router = express.Router();
const {
  createGroup,
  getGroupDetails,
  updateGroup,
  addMembers,
  removeMember,
  promoteAdmin,
  demoteAdmin,
  transferOwnership,
  leaveGroup,
  generateInviteLink,
  joinByInvite,
  createCustomRole,
  updateCustomRole,
  deleteCustomRole,
  assignMemberRoleAndTag,
  cleanGroupHistory,
  softDeleteGroup,
  requestGroupOldData,
  getGroupOldDataRequests,
  downloadGroupOldData
} = require('../controllers/groupController');
const { protect } = require('../middlewares/auth');
const { checkFeature } = require('../middlewares/checkFeature');

router.post('/', protect, checkFeature('chat'), createGroup);
router.get('/:id', protect, getGroupDetails);
router.put('/:id', protect, updateGroup);
router.post('/:id/members', protect, addMembers);
router.delete('/:id/members/:memberId', protect, removeMember);
router.post('/:id/promote/:memberId', protect, promoteAdmin);
router.post('/:id/demote/:memberId', protect, demoteAdmin);
router.post('/:id/transfer', protect, transferOwnership);
router.post('/:id/leave', protect, leaveGroup);
router.post('/:id/invite', protect, generateInviteLink);
router.post('/join/:code', protect, joinByInvite);

// Custom Roles & Member Tags
router.post('/:id/roles', protect, createCustomRole);
router.put('/:id/roles/:roleId', protect, updateCustomRole);
router.delete('/:id/roles/:roleId', protect, deleteCustomRole);
router.put('/:id/members/:memberId/role', protect, assignMemberRoleAndTag);
router.post('/:id/clean', protect, cleanGroupHistory);
router.delete('/:id', protect, softDeleteGroup);
router.post('/:id/old-data-requests', protect, requestGroupOldData);
router.get('/:id/old-data-requests', protect, getGroupOldDataRequests);
router.get('/:id/old-data-requests/:reqId/download', protect, downloadGroupOldData);

module.exports = router;
