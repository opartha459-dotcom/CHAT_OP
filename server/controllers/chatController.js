const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const Block = require('../models/Block');
const User = require('../models/User');

// @desc Get all conversations for current user
// @route GET /api/chats
const getConversations = async (req, res) => {
  try {
    const currentUserId = req.user._id;

    // Find all conversations where user is a participant and not deleted
    const conversations = await Conversation.find({
      participants: currentUserId,
      deletedFor: { $ne: currentUserId },
      isDeleted: { $ne: true }
    })
      .populate('participants', 'username nickname avatar status lastSeen privacySettings e2eePublicKey')
      .populate({
        path: 'lastMessage',
        populate: { path: 'sender', select: 'username nickname' }
      })
      .sort({ updatedAt: -1 })
      .lean();

    // Retrieve live in-memory online users to return accurate real-time presence
    let liveOnlineUsers = null;
    try {
      const setupSockets = require('../sockets');
      liveOnlineUsers = setupSockets.getOnlineUsers ? setupSockets.getOnlineUsers() : null;
    } catch (e) { }

    // Map through conversations and compute per-user flags
    const formattedConversations = conversations.map((conv) => {
      const isPinned = conv.pinnedBy?.some((id) => id.toString() === currentUserId.toString()) || false;
      const isArchived = conv.archivedBy?.some((id) => id.toString() === currentUserId.toString()) || false;
      const muteInfo = conv.mutedBy?.find((m) => m.user?.toString() === currentUserId.toString());
      const isMuted = muteInfo ? (!muteInfo.until || new Date(muteInfo.until) > new Date()) : false;

      const unreadCount = (conv.unreadCounts && conv.unreadCounts[currentUserId.toString()]) || 0;

      // Hide lastMessage preview if this user has deleted it for themselves
      const lastMsgDeletedForUser = Boolean(
        conv.lastMessage?.deletedFor?.some((id) => id.toString() === currentUserId.toString())
      );
      const effectiveLastMessage = lastMsgDeletedForUser ? null : conv.lastMessage;

      // Adjust participants' status to reflect true socket presence
      const participants = (conv.participants || []).map((p) => {
        if (!p || !p._id) return p;
        const pId = p._id.toString();
        const isOnline = Boolean(liveOnlineUsers && liveOnlineUsers.has(pId) && liveOnlineUsers.get(pId)?.size > 0);
        return {
          ...p,
          status: isOnline ? 'online' : 'offline'
        };
      });

      // For 1-on-1 private chat, identify the other party
      let otherUser = null;
      if (conv.type === 'private') {
        const found = participants.find((p) => p._id.toString() !== currentUserId.toString()) || participants[0];
        if (found) {
          otherUser = { ...found };
        }
      }

      const isOfficial = Boolean(
        conv.isOfficial ||
        otherUser?.isOfficial ||
        (otherUser?.username || '').toLowerCase() === 'pulsechat_official' ||
        (otherUser?.username || '').toLowerCase() === 'pulsechat'
      );

      if (isOfficial && otherUser) {
        otherUser.isOfficial = true;
        if (!otherUser.nickname || (otherUser.username || '').toLowerCase() === 'pulsechat_official') {
          otherUser.nickname = otherUser.nickname || 'PulseChat';
        }
      }

      return {
        _id: conv._id,
        type: conv.type,
        isOfficial,
        participants,
        groupDetails: conv.groupDetails,
        lastMessage: effectiveLastMessage,
        isEncrypted: conv.isEncrypted,
        isPinned,
        isArchived,
        isMuted,
        unreadCount,
        otherUser,
        updatedAt: conv.updatedAt,
        createdAt: conv.createdAt
      };
    });

    return res.json({ success: true, conversations: formattedConversations });
  } catch (error) {
    console.error('[Get Conversations Error]', error);
    return res.status(500).json({ success: false, message: 'Error retrieving conversations.' });
  }
};

// @desc Get or create private 1-on-1 conversation
// @route POST /api/chats/private
const getOrCreatePrivateChat = async (req, res) => {
  try {
    const { recipientId } = req.body;
    const currentUserId = req.user._id;

    if (!recipientId) {
      return res.status(400).json({ success: false, message: 'Recipient ID is required.' });
    }

    if (recipientId.toString() === currentUserId.toString()) {
      return res.status(400).json({ success: false, message: 'Cannot start conversation with yourself.' });
    }

    // Verify recipient exists and is not banned
    const recipient = await User.findById(recipientId);
    if (!recipient || recipient.isBanned || recipient.isDeactivated) {
      return res.status(404).json({ success: false, message: 'User not available.' });
    }

    // Check block list in both directions
    const isBlocked = await Block.findOne({
      $or: [
        { blocker: currentUserId, blocked: recipientId },
        { blocker: recipientId, blocked: currentUserId }
      ]
    });

    if (isBlocked) {
      return res.status(403).json({
        success: false,
        message: 'Cannot start conversation. Communication is blocked between these users.'
      });
    }

    // Find existing private conversation
    let conversation = await Conversation.findOne({
      type: 'private',
      participants: { $all: [currentUserId, recipientId], $size: 2 }
    })
      .populate('participants', 'username nickname avatar status lastSeen privacySettings e2eePublicKey')
      .populate('lastMessage');

    if (!conversation) {
      conversation = await Conversation.create({
        type: 'private',
        participants: [currentUserId, recipientId],
        isEncrypted: true,
        unreadCounts: {
          [currentUserId.toString()]: 0,
          [recipientId.toString()]: 0
        }
      });

      conversation = await Conversation.findById(conversation._id)
        .populate('participants', 'username nickname avatar status lastSeen privacySettings e2eePublicKey');
    } else {
      // If was previously deleted by current user, restore it
      if (conversation.deletedFor && conversation.deletedFor.includes(currentUserId)) {
        conversation.deletedFor = conversation.deletedFor.filter(
          (id) => id.toString() !== currentUserId.toString()
        );
        await conversation.save();
      }
    }

    const convObj = conversation.toObject ? conversation.toObject() : conversation;
    const otherUser = convObj.participants?.find(
      (p) => (p._id || p).toString() !== currentUserId.toString()
    ) || convObj.participants?.[0];

    return res.json({
      success: true,
      conversation: {
        ...convObj,
        otherUser
      }
    });
  } catch (error) {
    console.error('[Get Or Create Chat Error]', error);
    return res.status(500).json({ success: false, message: 'Error creating private chat.' });
  }
};

// @desc Toggle pin conversation
// @route POST /api/chats/:id/pin
const togglePin = async (req, res) => {
  try {
    const { id } = req.params;
    const currentUserId = req.user._id;

    const conversation = await Conversation.findOne({ _id: id, participants: currentUserId });
    if (!conversation) {
      return res.status(404).json({ success: false, message: 'Conversation not found.' });
    }

    const isPinned = conversation.pinnedBy.some((uid) => uid.toString() === currentUserId.toString());
    if (isPinned) {
      conversation.pinnedBy = conversation.pinnedBy.filter((uid) => uid.toString() !== currentUserId.toString());
    } else {
      conversation.pinnedBy.push(currentUserId);
    }

    await conversation.save();
    return res.json({ success: true, isPinned: !isPinned });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error pinning conversation.' });
  }
};

// @desc Toggle archive conversation
// @route POST /api/chats/:id/archive
const toggleArchive = async (req, res) => {
  try {
    const { id } = req.params;
    const currentUserId = req.user._id;

    const conversation = await Conversation.findOne({ _id: id, participants: currentUserId });
    if (!conversation) {
      return res.status(404).json({ success: false, message: 'Conversation not found.' });
    }

    const isArchived = conversation.archivedBy.some((uid) => uid.toString() === currentUserId.toString());
    if (isArchived) {
      conversation.archivedBy = conversation.archivedBy.filter((uid) => uid.toString() !== currentUserId.toString());
    } else {
      conversation.archivedBy.push(currentUserId);
    }

    await conversation.save();
    return res.json({ success: true, isArchived: !isArchived });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error archiving conversation.' });
  }
};

// @desc Mute/unmute conversation
// @route POST /api/chats/:id/mute
const toggleMute = async (req, res) => {
  try {
    const { id } = req.params;
    const { durationHours } = req.body; // 8, 24, or -1 for indefinite, 0 to unmute
    const currentUserId = req.user._id;

    const conversation = await Conversation.findOne({ _id: id, participants: currentUserId });
    if (!conversation) {
      return res.status(404).json({ success: false, message: 'Conversation not found.' });
    }

    const existingMuteIndex = conversation.mutedBy.findIndex((m) => m.user.toString() === currentUserId.toString());

    if (durationHours === 0 || durationHours === null) {
      // Unmute
      if (existingMuteIndex > -1) {
        conversation.mutedBy.splice(existingMuteIndex, 1);
      }
    } else {
      const until = durationHours > 0 ? new Date(Date.now() + durationHours * 3600 * 1000) : null;
      if (existingMuteIndex > -1) {
        conversation.mutedBy[existingMuteIndex].until = until;
      } else {
        conversation.mutedBy.push({ user: currentUserId, until });
      }
    }

    await conversation.save();
    return res.json({ success: true, message: 'Notification settings updated.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error muting conversation.' });
  }
};

// @desc Delete/clear conversation history for current user (keeps contact/conversation in UI)
// @route DELETE /api/chats/:id
const deleteConversation = async (req, res) => {
  try {
    const { id } = req.params;
    const currentUserId = req.user._id;

    const conversation = await Conversation.findOne({ _id: id, participants: currentUserId });
    if (!conversation) {
      return res.status(404).json({ success: false, message: 'Conversation not found.' });
    }

    // Mark all messages as deleted for this user, while keeping the conversation/user in their sidebar UI
    await Message.updateMany(
      { conversation: id, deletedFor: { $ne: currentUserId } },
      { $addToSet: { deletedFor: currentUserId } }
    );

    if (conversation.unreadCounts && typeof conversation.unreadCounts.set === 'function') {
      conversation.unreadCounts.set(currentUserId.toString(), 0);
    }

    await conversation.save();

    const io = req.app.get('io');
    if (io) {
      io.to(`user:${currentUserId}`).emit('conversation:deleted', {
        conversationId: id,
        clearedOnly: true
      });
    }

    return res.json({ success: true, clearedOnly: true, message: 'Conversation history cleared.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error deleting conversation.' });
  }
};

// @desc Mark conversation as read
// @route POST /api/chats/:id/read
const markAsRead = async (req, res) => {
  try {
    const { id } = req.params;
    const currentUserId = req.user._id;

    const convFilter = { _id: id };
    if (req.user?.role !== 'admin') {
      convFilter.participants = currentUserId;
    }
    const conversation = await Conversation.findOne(convFilter);
    if (!conversation) {
      return res.status(404).json({ success: false, message: 'Conversation not found.' });
    }

    if (conversation.unreadCounts && typeof conversation.unreadCounts.set === 'function') {
      conversation.unreadCounts.set(currentUserId.toString(), 0);
      await conversation.save();
    }

    // Update readBy & deliveredTo on unread messages in this conversation
    const unreadMsgs = await Message.find({
      conversation: id,
      sender: { $ne: currentUserId },
      'readBy.user': { $ne: currentUserId }
    }).select('_id').lean();

    const now = new Date();
    if (unreadMsgs.length > 0) {
      await Message.updateMany(
        {
          conversation: id,
          sender: { $ne: currentUserId },
          'readBy.user': { $ne: currentUserId }
        },
        {
          $push: {
            readBy: {
              user: currentUserId,
              readAt: now
            }
          }
        }
      );

      await Message.updateMany(
        {
          conversation: id,
          sender: { $ne: currentUserId },
          'deliveredTo.user': { $ne: currentUserId }
        },
        {
          $push: {
            deliveredTo: {
              user: currentUserId,
              deliveredAt: now
            }
          }
        }
      );
    }

    const io = req.app.get('io');
    if (io && unreadMsgs.length > 0) {
      io.to(id.toString()).emit('message:status_update', {
        conversationId: id.toString(),
        status: 'read',
        userId: currentUserId.toString(),
        markAll: true
      });
    }

    return res.json({ success: true, message: 'Conversation marked as read.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error updating read status.' });
  }
};

module.exports = {
  getConversations,
  getOrCreatePrivateChat,
  togglePin,
  toggleArchive,
  toggleMute,
  deleteConversation,
  markAsRead
};
