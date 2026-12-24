const crypto = require('crypto');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const User = require('../models/User');
const Block = require('../models/Block');

const ALL_GROUP_PERMS = [
  'editGroup',
  'addMembers',
  'removeMembers',
  'manageInvite',
  'manageRoles',
  'deleteMessages',
  'pinMessages'
];

function isGroupOwnerOrAdmin(group, userId) {
  const uid = userId.toString();
  const isOwner = group.groupDetails?.owner?.toString() === uid;
  const isAdmin = group.groupDetails?.admins?.some((a) => a.toString() === uid);
  return { isOwner, isAdmin };
}

function hasGroupPermission(group, userId, permKey) {
  const { isOwner, isAdmin } = isGroupOwnerOrAdmin(group, userId);
  if (isOwner || isAdmin) return true;
  const uid = userId.toString();
  const roleId = group.groupDetails?.memberRoles?.get
    ? group.groupDetails.memberRoles.get(uid)
    : group.groupDetails?.memberRoles?.[uid];
  if (!roleId) return false;
  const role = (group.groupDetails?.customRoles || []).find(
    (r) => r._id?.toString() === roleId.toString()
  );
  return Boolean(role?.permissions?.[permKey]);
}

function sanitizeRolePermissions(perms = {}) {
  const out = {};
  for (const key of ALL_GROUP_PERMS) {
    out[key] = Boolean(perms[key]);
  }
  return out;
}

async function getPopulatedGroup(groupId) {
  return Conversation.findById(groupId)
    .populate('participants', 'username nickname avatar status lastSeen privacySettings e2eePublicKey')
    .populate('lastMessage');
}

// Helper to create and broadcast group system notifications in real-time
const broadcastGroupSystemMessage = async (req, conversationId, content) => {
  try {
    const sysMsg = await Message.create({
      conversation: conversationId,
      sender: req.user._id,
      content,
      messageType: 'system'
    });

    await Conversation.findByIdAndUpdate(conversationId, {
      lastMessage: sysMsg._id
    });

    const populated = await Message.findById(sysMsg._id)
      .populate('sender', 'username nickname avatar status');

    const io = req.app?.get('io');
    if (io) {
      io.to(conversationId.toString()).emit('message:received', populated);
      io.to(conversationId.toString()).emit('conversation:updated', { conversationId });
    }

    return sysMsg;
  } catch (err) {
    console.error('[Group System Message Error]', err);
  }
};

// @desc Create a new group conversation
// @route POST /api/groups
const createGroup = async (req, res) => {
  try {
    const { name, description, avatar, participantIds, onlyAdminsCanMessage, onlyAdminsCanAddMembers } = req.body;
    const currentUserId = req.user._id;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Group name is required.' });
    }

    const uniqueParticipants = Array.from(new Set([
      currentUserId.toString(),
      ...(Array.isArray(participantIds) ? participantIds.map((id) => id.toString()) : [])
    ]));

    if (uniqueParticipants.length < 2) {
      return res.status(400).json({ success: false, message: 'A group must have at least 2 members.' });
    }

    const unreadCounts = {};
    uniqueParticipants.forEach((pId) => {
      unreadCounts[pId] = 0;
    });

    const group = await Conversation.create({
      type: 'group',
      participants: uniqueParticipants,
      groupDetails: {
        name: name.trim(),
        description: description ? description.trim() : '',
        avatar: avatar || '',
        owner: currentUserId,
        admins: [currentUserId],
        onlyAdminsCanMessage: !!onlyAdminsCanMessage,
        onlyAdminsCanAddMembers: !!onlyAdminsCanAddMembers,
        inviteCode: crypto.randomBytes(8).toString('hex'),
        inviteExpiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000)
      },
      isEncrypted: true,
      unreadCounts
    });

    // Create system message
    const systemMsg = await broadcastGroupSystemMessage(
      req,
      group._id,
      `${req.user.nickname || req.user.username} created group "${group.groupDetails.name}"`
    );

    const populatedGroup = await Conversation.findById(group._id)
      .populate('participants', 'username nickname avatar status lastSeen privacySettings e2eePublicKey')
      .populate('lastMessage');

    return res.status(201).json({ success: true, group: populatedGroup });
  } catch (error) {
    console.error('[Create Group Error]', error);
    return res.status(500).json({ success: false, message: 'Error creating group.' });
  }
};

// @desc Get group details
// @route GET /api/groups/:id
const getGroupDetails = async (req, res) => {
  try {
    const { id } = req.params;
    const currentUserId = req.user._id;

    const group = await Conversation.findOne({
      _id: id,
      type: 'group',
      participants: currentUserId
    })
      .populate('participants', 'username nickname avatar bio status lastSeen privacySettings e2eePublicKey')
      .populate('groupDetails.owner', 'username nickname avatar')
      .populate('groupDetails.admins', 'username nickname avatar');

    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found or you are not a member.' });
    }

    return res.json({ success: true, group });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error fetching group details.' });
  }
};

// @desc Update group details and permissions
// @route PUT /api/groups/:id
const updateGroup = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, avatar, onlyAdminsCanMessage, onlyAdminsCanAddMembers } = req.body;
    const currentUserId = req.user._id;

    const group = await Conversation.findOne({ _id: id, type: 'group', participants: currentUserId });
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found.' });
    }

    const canEdit = hasGroupPermission(group, currentUserId, 'editGroup');
    if (!canEdit) {
      return res.status(403).json({ success: false, message: 'You do not have permission to edit group settings.' });
    }

    const { isAdmin, isOwner } = isGroupOwnerOrAdmin(group, currentUserId);
    if (name !== undefined) group.groupDetails.name = name.trim();
    if (description !== undefined) group.groupDetails.description = description.trim();
    if (avatar !== undefined) group.groupDetails.avatar = avatar;
    if ((isAdmin || isOwner) && onlyAdminsCanMessage !== undefined) {
      group.groupDetails.onlyAdminsCanMessage = onlyAdminsCanMessage;
    }
    if ((isAdmin || isOwner) && onlyAdminsCanAddMembers !== undefined) {
      group.groupDetails.onlyAdminsCanAddMembers = onlyAdminsCanAddMembers;
    }

    group.markModified('groupDetails');
    await group.save();

    // Create and broadcast system notification message
    await broadcastGroupSystemMessage(
      req,
      group._id,
      `${req.user.nickname || req.user.username} updated the group settings.`
    );

    const populated = await getPopulatedGroup(group._id);
    const io = req.app?.get('io');
    if (io) {
      io.to(group._id.toString()).emit('conversation:updated', { conversationId: group._id, conversation: populated });
    }
    return res.json({ success: true, message: 'Group updated successfully.', group: populated });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error updating group.' });
  }
};

// @desc Add members to group
// @route POST /api/groups/:id/members
const addMembers = async (req, res) => {
  try {
    const { id } = req.params;
    const { memberIds } = req.body;
    const currentUserId = req.user._id;

    if (!Array.isArray(memberIds) || memberIds.length === 0) {
      return res.status(400).json({ success: false, message: 'memberIds array is required.' });
    }

    const group = await Conversation.findOne({ _id: id, type: 'group', participants: currentUserId });
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found.' });
    }

    const canAdd = !group.groupDetails.onlyAdminsCanAddMembers || hasGroupPermission(group, currentUserId, 'addMembers');

    if (!canAdd) {
      return res.status(403).json({ success: false, message: 'You do not have permission to add members to this group.' });
    }

    const newMembers = [];
    for (const memberId of memberIds) {
      if (!group.participants.some((p) => p.toString() === memberId.toString())) {
        // Check blocks
        const isBlocked = await Block.findOne({
          $or: [
            { blocker: currentUserId, blocked: memberId },
            { blocker: memberId, blocked: currentUserId }
          ]
        });
        if (!isBlocked) {
          group.participants.push(memberId);
          group.unreadCounts.set(memberId.toString(), 0);
          newMembers.push(memberId);
        }
      }
    }

    await group.save();

    if (newMembers.length > 0) {
      const addedUsers = await User.find({ _id: { $in: newMembers } }).select('username nickname');
      const names = addedUsers.map((u) => u.nickname || u.username).join(', ');
      await broadcastGroupSystemMessage(
        req,
        group._id,
        `${req.user.nickname || req.user.username} added ${names} to the group.`
      );
    }

    const updated = await Conversation.findById(group._id)
      .populate('participants', 'username nickname avatar status lastSeen privacySettings e2eePublicKey');

    return res.json({ success: true, message: 'Members added successfully.', group: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error adding members.' });
  }
};

// @desc Remove member from group
// @route DELETE /api/groups/:id/members/:memberId
const removeMember = async (req, res) => {
  try {
    const { id, memberId } = req.params;
    const currentUserId = req.user._id;

    const group = await Conversation.findOne({ _id: id, type: 'group', participants: currentUserId });
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found.' });
    }

    const { isOwner, isAdmin } = isGroupOwnerOrAdmin(group, currentUserId);
    const canRemove = isOwner || isAdmin || hasGroupPermission(group, currentUserId, 'removeMembers');
    const targetIsOwner = group.groupDetails.owner.toString() === memberId.toString();
    const targetIsAdmin = group.groupDetails.admins.some((a) => a.toString() === memberId.toString());

    if (targetIsOwner) {
      return res.status(400).json({ success: false, message: 'Group owner cannot be removed.' });
    }

    if (!canRemove) {
      return res.status(403).json({ success: false, message: 'You do not have permission to remove members.' });
    }

    if (!isOwner && targetIsAdmin) {
      return res.status(403).json({ success: false, message: 'Only the owner can remove group admins.' });
    }

    group.participants = group.participants.filter((p) => p.toString() !== memberId.toString());
    group.groupDetails.admins = group.groupDetails.admins.filter((a) => a.toString() !== memberId.toString());
    if (group.groupDetails.memberRoles) {
      group.groupDetails.memberRoles.delete(memberId.toString());
    }
    if (group.groupDetails.memberTags) {
      group.groupDetails.memberTags.delete(memberId.toString());
    }
    if (group.unreadCounts) {
      group.unreadCounts.delete(memberId.toString());
    }

    await group.save();

    const removedUser = await User.findById(memberId);
    await broadcastGroupSystemMessage(
      req,
      group._id,
      `${req.user.nickname || req.user.username} removed ${removedUser ? (removedUser.nickname || removedUser.username) : 'a user'} from the group.`
    );

    const populated = await getPopulatedGroup(group._id);
    const io = req.app?.get('io');
    if (io) {
      io.to(group._id.toString()).emit('conversation:updated', { conversationId: group._id, conversation: populated });
    }

    return res.json({ success: true, message: 'Member removed successfully.', group: populated });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error removing member.' });
  }
};

// @desc Promote member to admin
// @route POST /api/groups/:id/promote/:memberId
const promoteAdmin = async (req, res) => {
  try {
    const { id, memberId } = req.params;
    const currentUserId = req.user._id;

    const group = await Conversation.findOne({ _id: id, type: 'group', participants: currentUserId });
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found.' });
    }

    const isOwner = group.groupDetails.owner.toString() === currentUserId.toString();
    if (!isOwner) {
      return res.status(403).json({ success: false, message: 'Only the group owner can promote admins.' });
    }

    if (!group.groupDetails.admins.some((a) => a.toString() === memberId.toString())) {
      group.groupDetails.admins.push(memberId);
      await group.save();

      const promotedUser = await User.findById(memberId);
      await broadcastGroupSystemMessage(
        req,
        group._id,
        `${promotedUser ? (promotedUser.nickname || promotedUser.username) : 'A member'} was promoted to group admin.`
      );
    }

    const populated = await getPopulatedGroup(group._id);
    const io = req.app?.get('io');
    if (io) {
      io.to(group._id.toString()).emit('conversation:updated', { conversationId: group._id, conversation: populated });
    }

    return res.json({ success: true, message: 'Member promoted to admin.', group: populated });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error promoting member.' });
  }
};

// @desc Demote admin to member
// @route POST /api/groups/:id/demote/:memberId
const demoteAdmin = async (req, res) => {
  try {
    const { id, memberId } = req.params;
    const currentUserId = req.user._id;

    const group = await Conversation.findOne({ _id: id, type: 'group', participants: currentUserId });
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found.' });
    }

    const isOwner = group.groupDetails.owner.toString() === currentUserId.toString();
    if (!isOwner) {
      return res.status(403).json({ success: false, message: 'Only the group owner can demote admins.' });
    }

    group.groupDetails.admins = group.groupDetails.admins.filter((a) => a.toString() !== memberId.toString());
    await group.save();

    const demotedUser = await User.findById(memberId);
    await broadcastGroupSystemMessage(
      req,
      group._id,
      `${demotedUser ? (demotedUser.nickname || demotedUser.username) : 'An admin'} was demoted to regular member.`
    );

    const populated = await getPopulatedGroup(group._id);
    const io = req.app?.get('io');
    if (io) {
      io.to(group._id.toString()).emit('conversation:updated', { conversationId: group._id, conversation: populated });
    }

    return res.json({ success: true, message: 'Admin demoted to member.', group: populated });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error demoting admin.' });
  }
};

// @desc Transfer group ownership
// @route POST /api/groups/:id/transfer
const transferOwnership = async (req, res) => {
  try {
    const { id } = req.params;
    const { newOwnerId } = req.body;
    const currentUserId = req.user._id;

    const group = await Conversation.findOne({ _id: id, type: 'group', participants: currentUserId });
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found.' });
    }

    if (group.groupDetails.owner.toString() !== currentUserId.toString()) {
      return res.status(403).json({ success: false, message: 'Only the current owner can transfer ownership.' });
    }

    if (!group.participants.some((p) => p.toString() === newOwnerId.toString())) {
      return res.status(400).json({ success: false, message: 'New owner must be a member of the group.' });
    }

    group.groupDetails.owner = newOwnerId;
    if (!group.groupDetails.admins.some((a) => a.toString() === newOwnerId.toString())) {
      group.groupDetails.admins.push(newOwnerId);
    }

    await group.save();

    const newOwnerUser = await User.findById(newOwnerId);
    await broadcastGroupSystemMessage(
      req,
      group._id,
      `${req.user.nickname || req.user.username} transferred group ownership to ${newOwnerUser ? (newOwnerUser.nickname || newOwnerUser.username) : 'another member'}.`
    );

    return res.json({ success: true, message: 'Ownership transferred successfully.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error transferring ownership.' });
  }
};

// @desc Leave group
// @route POST /api/groups/:id/leave
const leaveGroup = async (req, res) => {
  try {
    const { id } = req.params;
    const currentUserId = req.user._id;

    const group = await Conversation.findOne({ _id: id, type: 'group', participants: currentUserId });
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found.' });
    }

    group.participants = group.participants.filter((p) => p.toString() !== currentUserId.toString());
    group.groupDetails.admins = group.groupDetails.admins.filter((a) => a.toString() !== currentUserId.toString());

    // If leaving user is owner, transfer ownership to oldest admin or member
    if (group.groupDetails.owner.toString() === currentUserId.toString()) {
      if (group.groupDetails.admins.length > 0) {
        group.groupDetails.owner = group.groupDetails.admins[0];
      } else if (group.participants.length > 0) {
        group.groupDetails.owner = group.participants[0];
        group.groupDetails.admins.push(group.participants[0]);
      }
    }

    await broadcastGroupSystemMessage(
      req,
      group._id,
      `${req.user.nickname || req.user.username} left the group.`
    );

    await group.save();

    return res.json({ success: true, message: 'You have left the group.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error leaving group.' });
  }
};

// @desc Generate new invite link
// @route POST /api/groups/:id/invite
const generateInviteLink = async (req, res) => {
  try {
    const { id } = req.params;
    const currentUserId = req.user._id;

    const group = await Conversation.findOne({ _id: id, type: 'group', participants: currentUserId });
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found.' });
    }

    if (!hasGroupPermission(group, currentUserId, 'manageInvite')) {
      return res.status(403).json({ success: false, message: 'You do not have permission to generate invite links.' });
    }

    group.groupDetails.inviteCode = crypto.randomBytes(8).toString('hex');
    group.groupDetails.inviteExpiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000);
    await group.save();

    return res.json({
      success: true,
      inviteCode: group.groupDetails.inviteCode,
      inviteExpiresAt: group.groupDetails.inviteExpiresAt
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error generating invite link.' });
  }
};

// @desc Join group using invite code
// @route POST /api/groups/join/:code
const joinByInvite = async (req, res) => {
  try {
    const { code } = req.params;
    const currentUserId = req.user._id;

    const group = await Conversation.findOne({
      type: 'group',
      'groupDetails.inviteCode': code
    });

    if (!group) {
      return res.status(404).json({ success: false, message: 'Invalid or expired invite link.' });
    }

    if (group.groupDetails.inviteExpiresAt && new Date(group.groupDetails.inviteExpiresAt) < new Date()) {
      return res.status(400).json({ success: false, message: 'This invite link has expired.' });
    }

    if (group.participants.some((p) => p.toString() === currentUserId.toString())) {
      return res.json({ success: true, message: 'You are already a member of this group.', groupId: group._id });
    }

    group.participants.push(currentUserId);
    group.unreadCounts.set(currentUserId.toString(), 0);
    await group.save();

    await broadcastGroupSystemMessage(
      req,
      group._id,
      `${req.user.nickname || req.user.username} joined via invite link.`
    );

    return res.json({ success: true, message: `Successfully joined "${group.groupDetails.name}".`, groupId: group._id });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error joining group.' });
  }
};

// @desc Create custom role in group
// @route POST /api/groups/:id/roles
const createCustomRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, tag, color, permissions } = req.body;
    const currentUserId = req.user._id;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Role name is required.' });
    }

    const group = await Conversation.findOne({ _id: id, type: 'group', participants: currentUserId });
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found.' });
    }

    if (!hasGroupPermission(group, currentUserId, 'manageRoles')) {
      return res.status(403).json({ success: false, message: 'You do not have permission to manage roles.' });
    }

    if (!Array.isArray(group.groupDetails.customRoles)) {
      group.groupDetails.customRoles = [];
    }

    group.groupDetails.customRoles.push({
      name: name.trim().slice(0, 30),
      tag: (tag || '').trim().slice(0, 24),
      color: (color || '#6366f1').trim(),
      permissions: sanitizeRolePermissions(permissions)
    });

    await group.save();

    const populated = await getPopulatedGroup(group._id);
    const io = req.app?.get('io');
    if (io) {
      io.to(group._id.toString()).emit('conversation:updated', { conversationId: group._id, conversation: populated });
    }

    return res.status(201).json({
      success: true,
      message: 'Custom role created.',
      customRoles: populated?.groupDetails?.customRoles || group.groupDetails.customRoles,
      group: populated
    });
  } catch (error) {
    console.error('[Create Custom Role Error]', error);
    return res.status(500).json({ success: false, message: 'Error creating custom role.' });
  }
};

// @desc Update custom role in group
// @route PUT /api/groups/:id/roles/:roleId
const updateCustomRole = async (req, res) => {
  try {
    const { id, roleId } = req.params;
    const { name, tag, color, permissions } = req.body;
    const currentUserId = req.user._id;

    const group = await Conversation.findOne({ _id: id, type: 'group', participants: currentUserId });
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found.' });
    }

    if (!hasGroupPermission(group, currentUserId, 'manageRoles')) {
      return res.status(403).json({ success: false, message: 'You do not have permission to manage roles.' });
    }

    const role = (group.groupDetails.customRoles || []).find((r) => r._id?.toString() === roleId.toString());
    if (!role) {
      return res.status(404).json({ success: false, message: 'Custom role not found.' });
    }

    if (name !== undefined && name.trim()) role.name = name.trim().slice(0, 30);
    if (tag !== undefined) role.tag = tag.trim().slice(0, 24);
    if (color !== undefined && color.trim()) role.color = color.trim();
    if (permissions !== undefined) role.permissions = sanitizeRolePermissions(permissions);

    await group.save();

    const populated = await getPopulatedGroup(group._id);
    const io = req.app?.get('io');
    if (io) {
      io.to(group._id.toString()).emit('conversation:updated', { conversationId: group._id, conversation: populated });
    }

    return res.json({
      success: true,
      message: 'Custom role updated.',
      customRoles: populated?.groupDetails?.customRoles || group.groupDetails.customRoles,
      group: populated
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error updating custom role.' });
  }
};

// @desc Delete custom role in group
// @route DELETE /api/groups/:id/roles/:roleId
const deleteCustomRole = async (req, res) => {
  try {
    const { id, roleId } = req.params;
    const currentUserId = req.user._id;

    const group = await Conversation.findOne({ _id: id, type: 'group', participants: currentUserId });
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found.' });
    }

    if (!hasGroupPermission(group, currentUserId, 'manageRoles')) {
      return res.status(403).json({ success: false, message: 'You do not have permission to manage roles.' });
    }

    group.groupDetails.customRoles = (group.groupDetails.customRoles || []).filter(
      (r) => r._id?.toString() !== roleId.toString()
    );

    if (group.groupDetails.memberRoles) {
      for (const [uid, assignedRoleId] of group.groupDetails.memberRoles.entries()) {
        if (assignedRoleId === roleId.toString()) {
          group.groupDetails.memberRoles.delete(uid);
        }
      }
      group.markModified('groupDetails.memberRoles');
    }

    await group.save();

    const populated = await getPopulatedGroup(group._id);
    const io = req.app?.get('io');
    if (io) {
      io.to(group._id.toString()).emit('conversation:updated', { conversationId: group._id, conversation: populated });
    }

    return res.json({
      success: true,
      message: 'Custom role deleted.',
      customRoles: populated?.groupDetails?.customRoles || group.groupDetails.customRoles,
      group: populated
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error deleting custom role.' });
  }
};

// @desc Assign/clear custom role and/or tag for a group member
// @route PUT /api/groups/:id/members/:memberId/role
const assignMemberRoleAndTag = async (req, res) => {
  try {
    const { id, memberId } = req.params;
    const { roleId, tag } = req.body;
    const currentUserId = req.user._id;

    const group = await Conversation.findOne({ _id: id, type: 'group', participants: currentUserId });
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found.' });
    }

    if (!hasGroupPermission(group, currentUserId, 'manageRoles')) {
      return res.status(403).json({ success: false, message: 'You do not have permission to assign roles or tags.' });
    }

    if (!group.participants.some((p) => p.toString() === memberId.toString())) {
      return res.status(404).json({ success: false, message: 'Member not found in this group.' });
    }

    if (!group.groupDetails.memberRoles) {
      group.groupDetails.memberRoles = new Map();
    }
    if (!group.groupDetails.memberTags) {
      group.groupDetails.memberTags = new Map();
    }

    if (roleId !== undefined) {
      if (!roleId) {
        group.groupDetails.memberRoles.delete(memberId.toString());
      } else {
        const exists = (group.groupDetails.customRoles || []).some(
          (r) => r._id?.toString() === roleId.toString()
        );
        if (!exists) {
          return res.status(404).json({ success: false, message: 'Role not found.' });
        }
        group.groupDetails.memberRoles.set(memberId.toString(), roleId.toString());
      }
    }

    if (tag !== undefined) {
      const cleanTag = String(tag || '').trim().slice(0, 24);
      if (!cleanTag) {
        group.groupDetails.memberTags.delete(memberId.toString());
      } else {
        group.groupDetails.memberTags.set(memberId.toString(), cleanTag);
      }
    }

    group.markModified('groupDetails.memberRoles');
    group.markModified('groupDetails.memberTags');
    await group.save();

    const populated = await getPopulatedGroup(group._id);
    const io = req.app?.get('io');
    if (io) {
      io.to(group._id.toString()).emit('conversation:updated', { conversationId: group._id, conversation: populated });
    }

    return res.json({
      success: true,
      message: 'Member role & tag updated.',
      group: populated
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error updating member role & tag.' });
  }
};

// POST /api/groups/:id/clean (Owner or Admin clears group message history)
const cleanGroupHistory = async (req, res) => {
  try {
    const group = await Conversation.findById(req.params.id);
    if (!group || group.type !== 'group' || group.isDeleted) {
      return res.status(404).json({ success: false, message: 'Group not found.' });
    }
    const { isOwner, isAdmin } = isGroupOwnerOrAdmin(group, req.user._id);
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Only group owner or admins can clean group history.' });
    }

    const r = await Message.deleteMany({ conversation: group._id });
    group.lastMessage = null;
    group.pinnedMessages = [];
    await group.save();

    const io = req.app.get('io');
    if (io) {
      io.to(group._id.toString()).emit('group:updated', { conversationId: group._id.toString(), cleaned: true });
    }

    return res.json({ success: true, message: `Cleared ${r.deletedCount || 0} message(s) from group.`, deletedCount: r.deletedCount || 0 });
  } catch (err) {
    console.error('[group] cleanGroupHistory:', err);
    return res.status(500).json({ success: false, message: 'Failed to clean group history.' });
  }
};

// DELETE /api/groups/:id (Owner or Admin moves group to Trash DB; Super Admin permanently deletes)
const softDeleteGroup = async (req, res) => {
  try {
    const group = await Conversation.findById(req.params.id);
    if (!group || group.type !== 'group' || group.isDeleted) {
      return res.status(404).json({ success: false, message: 'Group not found.' });
    }
    const { isOwner, isAdmin } = isGroupOwnerOrAdmin(group, req.user._id);
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Only group owner or admins can delete this group.' });
    }

    group.isDeleted = true;
    group.deletedAt = new Date();
    group.deletedBy = req.user._id;
    await group.save();

    const io = req.app.get('io');
    if (io) {
      (group.participants || []).forEach((pid) => {
        io.to(`user:${pid.toString()}`).emit('conversation:deleted', { conversationId: group._id.toString() });
      });
    }

    return res.json({
      success: true,
      message: 'Group moved to Trash DB. Only PulseChat Super Admin can permanently delete or restore it.'
    });
  } catch (err) {
    console.error('[group] softDeleteGroup:', err);
    return res.status(500).json({ success: false, message: 'Failed to move group to Trash.' });
  }
};

// POST /api/groups/:id/old-data-requests (Owner or Admin requests old group data)
const requestGroupOldData = async (req, res) => {
  try {
    const group = await Conversation.findById(req.params.id);
    if (!group || group.type !== 'group') {
      return res.status(404).json({ success: false, message: 'Group not found.' });
    }
    const { isOwner, isAdmin } = isGroupOwnerOrAdmin(group, req.user._id);
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Only group owner or admins can request old group data.' });
    }

    const EntityDataRequest = require('../models/EntityDataRequest');
    const { resolveDurationRange } = require('../utils/durationHelper');
    const { durationPreset = '1_year', dateFrom, dateTo, categories = ['messages', 'members', 'pinned_messages'], reason = '' } = req.body;
    const range = resolveDurationRange({ durationPreset, dateFrom, dateTo });

    const doc = await EntityDataRequest.create({
      entityType: 'group',
      group: group._id,
      entityName: group.groupDetails?.name || 'Group',
      requestedBy: req.user._id,
      durationPreset: range.durationPreset,
      dateFrom: range.dateFrom,
      dateTo: range.dateTo,
      requestedCategories: Array.isArray(categories) && categories.length > 0 ? categories : ['messages', 'members', 'pinned_messages'],
      reason: String(reason || '').trim().slice(0, 500)
    });

    require('../utils/adminNotify').notifyAdminPanels(req.app.get('io'), { area: 'entity-data-requests', message: `New group data request: ${group.groupDetails?.name || 'Group'}` });
    return res.status(201).json({ success: true, request: doc });
  } catch (err) {
    console.error('[group] requestGroupOldData:', err);
    return res.status(500).json({ success: false, message: 'Failed to submit group old data request.' });
  }
};

// GET /api/groups/:id/old-data-requests
const getGroupOldDataRequests = async (req, res) => {
  try {
    const group = await Conversation.findById(req.params.id);
    if (!group || group.type !== 'group') {
      return res.status(404).json({ success: false, message: 'Group not found.' });
    }
    const { isOwner, isAdmin } = isGroupOwnerOrAdmin(group, req.user._id);
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    const EntityDataRequest = require('../models/EntityDataRequest');
    const requests = await EntityDataRequest.find({
      entityType: 'group',
      group: group._id
    })
      .sort({ createdAt: -1 })
      .lean();
    return res.json({ success: true, requests });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load old data requests.' });
  }
};

// GET /api/groups/:id/old-data-requests/:reqId/download
const downloadGroupOldData = async (req, res) => {
  try {
    const group = await Conversation.findById(req.params.id).populate('participants', 'username nickname email').lean();
    if (!group || group.type !== 'group') {
      return res.status(404).json({ success: false, message: 'Group not found.' });
    }
    const { isOwner, isAdmin } = isGroupOwnerOrAdmin(group, req.user._id);
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    const EntityDataRequest = require('../models/EntityDataRequest');
    const { buildDateFilter } = require('../utils/durationHelper');
    const requestDoc = await EntityDataRequest.findOne({
      _id: req.params.reqId,
      entityType: 'group',
      group: group._id
    }).lean();

    if (!requestDoc) return res.status(404).json({ success: false, message: 'Request not found.' });
    if (requestDoc.status !== 'approved') {
      return res.status(403).json({ success: false, message: 'Request has not been approved by PulseChat Admin yet.' });
    }

    const cats = requestDoc.requestedCategories || [];
    const createdFilter = buildDateFilter('createdAt', requestDoc.dateFrom, requestDoc.dateTo);
    const payload = {
      group: { id: group._id, name: group.groupDetails?.name || 'Group' },
      durationPreset: requestDoc.durationPreset,
      dateFrom: requestDoc.dateFrom,
      dateTo: requestDoc.dateTo,
      exportedAt: new Date().toISOString(),
      data: {}
    };

    if (cats.includes('messages')) {
      payload.data.messages = await Message.find({ conversation: group._id, ...createdFilter })
        .populate('sender', 'username nickname')
        .sort({ createdAt: 1 })
        .lean();
    }
    if (cats.includes('members')) {
      payload.data.members = group.participants || [];
    }
    if (cats.includes('pinned_messages')) {
      payload.data.pinnedMessages = group.pinnedMessages || [];
    }

    return res.json({ success: true, exportPackage: payload });
  } catch (err) {
    console.error('[group] downloadGroupOldData:', err);
    return res.status(500).json({ success: false, message: 'Failed to export approved group data.' });
  }
};

module.exports = {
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
};
