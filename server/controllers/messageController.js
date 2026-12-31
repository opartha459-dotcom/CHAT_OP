const Message = require('../models/Message');
const Conversation = require('../models/Conversation');
const Block = require('../models/Block');
const User = require('../models/User');

// Strict server-side sanitizer so no script/handler/dangerous tag can ever be stored in chat messages
const ALLOWED_MSG_TAGS = new Set(['b', 'strong', 'i', 'em', 'u', 's', 'br', 'span', 'a', 'p', 'div']);
const sanitizeMessageContent = (input) => {
  if (typeof input !== 'string' || !input) return '';
  if (!/[<>]/.test(input)) return input;
  // Strip dangerous tags AND their inner contents
  let cleaned = input
    .replace(/<(script|style|iframe|object|embed|svg|math|noscript|template|form|input|button|textarea|select)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|svg|math|noscript|template|form|input|button|textarea|select)[^>]*\/?>/gi, '');
  // Allowlist safe formatting tags & safe inline CSS (no url(), expression(), javascript:)
  cleaned = cleaned.replace(/<\/?([a-zA-Z0-9-]+)([^>]*)>/g, (full, rawTag, rawAttrs) => {
    const tag = rawTag.toLowerCase();
    const isClosing = full.startsWith('</');
    if (!ALLOWED_MSG_TAGS.has(tag)) return '';
    if (isClosing) return tag === 'br' ? '' : `</${tag}>`;
    if (tag === 'br') return '<br/>';
    if (tag === 'a') {
      const hrefMatch = rawAttrs.match(/href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const rawHref = (hrefMatch ? (hrefMatch[1] || hrefMatch[2] || hrefMatch[3]) : '').trim();
      if (!/^(https?:\/\/|mailto:|tel:|\/)/i.test(rawHref)) return '<span>';
      return `<a href="${rawHref.replace(/"/g, '&quot;')}">`;
    }
    const styleMatch = rawAttrs.match(/style\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    if (styleMatch) {
      const rawStyle = styleMatch[1] || styleMatch[2] || '';
      if (!/url\s*\(|expression\s*\(|javascript:|behavior\s*:/i.test(rawStyle)) {
        return `<${tag} style="${rawStyle.replace(/"/g, '&quot;')}">`;
      }
    }
    return `<${tag}>`;
  });
  return cleaned;
};

// @desc Get paginated messages in a conversation
// @route GET /api/messages/:conversationId
const getMessages = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const { before, limit = 40 } = req.query;
    const currentUserId = req.user._id;

    // Verify user is in conversation (or is admin with platform oversight)
    const convFilter = { _id: conversationId };
    if (req.user?.role !== 'admin') {
      convFilter.participants = currentUserId;
    }
    const conversation = await Conversation.findOne(convFilter);

    if (!conversation) {
      return res.status(403).json({ success: false, message: 'Access denied to conversation messages.' });
    }

    const query = {
      conversation: conversationId
    };
    if (req.user?.role !== 'admin') {
      query.deletedFor = { $ne: currentUserId };
    }

    if (before) {
      query.createdAt = { $lt: new Date(before) };
    }

    const messages = await Message.find(query)
      .sort({ createdAt: -1 })
      .limit(parseInt(limit, 10))
      .populate('sender', 'username nickname avatar status')
      .populate({
        path: 'replyTo',
        select: 'content sender messageType isEncrypted fileUrl',
        populate: { path: 'sender', select: 'username nickname' }
      })
      .lean();

    return res.json({
      success: true,
      messages: messages.reverse(),
      hasMore: messages.length === parseInt(limit, 10)
    });
  } catch (error) {
    console.error('[Get Messages Error]', error);
    return res.status(500).json({ success: false, message: 'Error retrieving messages.' });
  }
};

// @desc Send a message
// @route POST /api/messages/:conversationId
const sendMessage = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const {
      content,
      isEncrypted,
      encryptionMetadata,
      messageType = 'text',
      fileUrl,
      fileName,
      fileSize,
      fileMimeType,
      spriteGrid,
      replyTo,
      forwardFrom,
      mentions
    } = req.body;
    const currentUserId = req.user._id;

    const conversation = await Conversation.findOne({
      _id: conversationId,
      participants: currentUserId
    });

    if (!conversation) {
      return res.status(403).json({ success: false, message: 'You are not a participant in this conversation.' });
    }

    // Check block list for 1-on-1 chats
    if (conversation.type === 'private') {
      const otherParticipant = conversation.participants.find(
        (p) => p.toString() !== currentUserId.toString()
      );
      if (otherParticipant) {
        const isBlocked = await Block.findOne({
          $or: [
            { blocker: currentUserId, blocked: otherParticipant },
            { blocker: otherParticipant, blocked: currentUserId }
          ]
        });
        if (isBlocked) {
          return res.status(403).json({ success: false, message: 'Cannot send message. Communication is blocked.' });
        }
      }
    }

    // Check admin restrictions for group chats
    if (conversation.type === 'group' && conversation.groupDetails.onlyAdminsCanMessage) {
      const isAdmin = conversation.groupDetails.admins.some((a) => a.toString() === currentUserId.toString());
      const isOwner = conversation.groupDetails.owner.toString() === currentUserId.toString();
      if (!isAdmin && !isOwner) {
        return res.status(403).json({ success: false, message: 'Only group admins can send messages in this group.' });
      }
    }

    const message = await Message.create({
      conversation: conversationId,
      sender: currentUserId,
      content: isEncrypted ? (content || '') : sanitizeMessageContent(content || ''),
      isEncrypted: !!isEncrypted,
      encryptionMetadata: encryptionMetadata || {},
      messageType,
      fileUrl: fileUrl || '',
      fileName: fileName || '',
      fileSize: fileSize || 0,
      fileMimeType: fileMimeType || '',
      spriteGrid: spriteGrid && typeof spriteGrid === 'object' ? spriteGrid : null,
      replyTo: replyTo || null,
      forwardFrom: forwardFrom || null,
      mentions: Array.isArray(mentions) ? mentions : [],
      readBy: [{ user: currentUserId, readAt: new Date() }],
      deliveredTo: [{ user: currentUserId, deliveredAt: new Date() }]
    });

    // Update conversation lastMessage & increment unreadCounts for other participants
    conversation.lastMessage = message._id;
    if (!conversation.unreadCounts) conversation.unreadCounts = new Map();

    conversation.participants.forEach((pId) => {
      if (pId.toString() !== currentUserId.toString()) {
        const currentCount = conversation.unreadCounts.get(pId.toString()) || 0;
        conversation.unreadCounts.set(pId.toString(), currentCount + 1);
      }
    });

    // Restore conversation if other users had deleted it
    conversation.deletedFor = [];
    await conversation.save();

    const populatedMessage = await Message.findById(message._id)
      .populate('sender', 'username nickname avatar status')
      .populate({
        path: 'replyTo',
        select: 'content sender messageType isEncrypted fileUrl',
        populate: { path: 'sender', select: 'username nickname' }
      });

    // Emit via socket if io is attached to app
    const io = req.app.get('io');
    if (io) {
      const convIdStr = conversationId.toString();

      // 1. Emit to the conversation room
      io.to(convIdStr).emit('message:received', populatedMessage);
      io.to(convIdStr).emit('message:new', populatedMessage);

      // 2. ALSO emit directly to each participant's personal user room!
      // This GUARANTEES instant delivery even if a user hasn't joined conversationId room yet
      conversation.participants.forEach((pId) => {
        const userRoom = `user:${pId.toString()}`;
        io.to(userRoom).emit('message:received', populatedMessage);
        io.to(userRoom).emit('message:new', populatedMessage);
        io.to(userRoom).emit('conversation:updated', {
          conversationId: convIdStr,
          lastMessage: populatedMessage,
          unreadCounts: Object.fromEntries(conversation.unreadCounts)
        });
      });

      // 3. Fire-and-forget Web Push for backgrounded/offline recipients (respects non-self)
      try {
        const { sendGenericPushNotification } = require('../utils/webPush');
        const senderLabel =
          populatedMessage.sender?.nickname ||
          populatedMessage.sender?.username ||
          'New message';
        const previewBody = isEncrypted
          ? 'Encrypted message'
          : messageType === 'image'
            ? 'Sent a photo'
            : messageType === 'video'
              ? 'Sent a video'
              : messageType === 'audio'
                ? 'Sent a voice message'
                : messageType === 'file'
                  ? `Sent a file: ${fileName || 'Attachment'}`
                  : (populatedMessage.content || 'New message');
        conversation.participants.forEach((pId) => {
          if (pId.toString() !== currentUserId.toString()) {
            sendGenericPushNotification(pId, {
              type: 'message',
              senderId: currentUserId.toString(),
              title: senderLabel,
              body: previewBody,
              url: '/chat',
              tag: `chat-${convIdStr}`
            }).catch(() => {});
          }
        });

        // Strict mention notifications: ONLY participants inside this chat/group get notified
        if (!isEncrypted && populatedMessage.content) {
          const { notifyMentionedUsers } = require('../utils/mentions');
          notifyMentionedUsers({
            io,
            sender: populatedMessage.sender,
            text: populatedMessage.content,
            contextType: 'chat',
            allowedUserIds: conversation.participants.map((id) => id.toString()),
            conversationId: convIdStr,
            url: '/chat'
          }).catch(() => {});
        }
      } catch {}

      // 3. If official conversation, synchronize in real time to admin dashboard
      if (conversation.isOfficial) {
        io.to('admin:room').emit('admin:official_reply_sent', {
          conversationId: convIdStr,
          userId: currentUserId,
          message: populatedMessage
        });
      }
    }

    return res.status(201).json({ success: true, message: populatedMessage });
  } catch (error) {
    console.error('[Send Message Error]', error);
    return res.status(500).json({ success: false, message: 'Error sending message.' });
  }
};

// @desc Edit an existing message
// @route PUT /api/messages/:id
const editMessage = async (req, res) => {
  try {
    const { id } = req.params;
    const { content } = req.body;
    const currentUserId = req.user._id;

    const message = await Message.findOne({ _id: id, sender: currentUserId });
    if (!message) {
      return res.status(404).json({ success: false, message: 'Message not found or unauthorized.' });
    }

    if (message.isDeletedForEveryone) {
      return res.status(400).json({ success: false, message: 'Cannot edit deleted message.' });
    }

    message.content = message.isEncrypted ? content : sanitizeMessageContent(content || '');
    message.isEdited = true;
    message.editedAt = new Date();
    await message.save();

    const populated = await Message.findById(message._id)
      .populate('sender', 'username nickname avatar status')
      .populate({
        path: 'replyTo',
        select: 'content sender messageType isEncrypted fileUrl',
        populate: { path: 'sender', select: 'username nickname' }
      });

    const io = req.app.get('io');
    if (io) {
      io.to(message.conversation.toString()).emit('message:edited', populated);
    }

    return res.json({ success: true, message: populated });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error editing message.' });
  }
};

// @desc Delete or schedule deletion of a message
// @route DELETE /api/messages/:id
const deleteMessage = async (req, res) => {
  try {
    const { id } = req.params;
    const { deleteType = 'forMe', scheduledDeleteAt = null, cancelSchedule = false } = req.body || {}; // 'forMe' or 'forEveryone'
    const currentUserId = req.user._id;

    const message = await Message.findById(id);
    if (!message) {
      return res.status(404).json({ success: false, message: 'Message not found.' });
    }

    const conversation = await Conversation.findById(message.conversation);
    if (!conversation || !conversation.participants.some((p) => p.toString() === currentUserId.toString())) {
      return res.status(403).json({ success: false, message: 'Unauthorized.' });
    }

    const isSender = message.sender.toString() === currentUserId.toString();
    const isGroupAdmin =
      conversation.type === 'group' &&
      Array.isArray(conversation.groupDetails?.admins) &&
      conversation.groupDetails.admins.some((a) => a.toString() === currentUserId.toString());

    const io = req.app.get('io');

    // Cancel an existing scheduled delete
    if (cancelSchedule) {
      message.scheduledDeleteAt = null;
      message.scheduledDeleteType = null;
      message.scheduledDeleteBy = null;
      await message.save();
      if (io) {
        io.to(message.conversation.toString()).emit('message:updated', message);
      }
      return res.json({
        success: true,
        scheduled: false,
        message: 'Scheduled deletion cancelled.'
      });
    }

    // Schedule a future deletion
    if (scheduledDeleteAt) {
      const targetDate = new Date(scheduledDeleteAt);
      if (Number.isNaN(targetDate.getTime()) || targetDate.getTime() <= Date.now() + 5000) {
        return res.status(400).json({
          success: false,
          message: 'Please choose a future time (at least 10 seconds from now).'
        });
      }
      if (deleteType === 'forEveryone' && !isSender && !isGroupAdmin) {
        return res.status(403).json({
          success: false,
          message: 'Only sender or group admins can schedule delete for everyone.'
        });
      }

      message.scheduledDeleteAt = targetDate;
      message.scheduledDeleteType = deleteType === 'forEveryone' ? 'forEveryone' : 'forMe';
      message.scheduledDeleteBy = currentUserId;
      await message.save();

      if (io && deleteType === 'forEveryone') {
        io.to(message.conversation.toString()).emit('message:updated', message);
      }

      // Also keep a global reference to io so the background sweeper can emit live deletes
      if (io && !global.__pulsechat_delete_sweeper_started) {
        global.__pulsechat_delete_sweeper_started = true;
        setInterval(async () => {
          try {
            const due = await Message.find({
              scheduledDeleteAt: { $ne: null, $lte: new Date() },
              isDeletedForEveryone: { $ne: true }
            }).limit(50);

            for (const m of due) {
              if (m.scheduledDeleteType === 'forEveryone') {
                m.isDeletedForEveryone = true;
                m.content = 'This message was deleted';
                m.fileUrl = '';
                m.scheduledDeleteAt = null;
                m.scheduledDeleteType = null;
                m.scheduledDeleteBy = null;
                await m.save();
                io.to(m.conversation.toString()).emit('message:deleted', {
                  messageId: m._id,
                  conversationId: m.conversation,
                  forEveryone: true
                });
              } else {
                const targetUser = m.scheduledDeleteBy;
                if (targetUser && !m.deletedFor.some((uid) => uid.toString() === targetUser.toString())) {
                  m.deletedFor.push(targetUser);
                }
                m.scheduledDeleteAt = null;
                m.scheduledDeleteType = null;
                m.scheduledDeleteBy = null;
                await m.save();
                if (targetUser) {
                  io.to(`user:${targetUser.toString()}`).emit('message:deleted', {
                    messageId: m._id,
                    conversationId: m.conversation,
                    forEveryone: false
                  });
                }
              }
            }
          } catch (sweepErr) {
            console.warn('[ScheduledDeleteSweeper]', sweepErr.message);
          }
        }, 15000);
      }

      return res.json({
        success: true,
        scheduled: true,
        scheduledDeleteAt: targetDate.toISOString(),
        scheduledDeleteType: message.scheduledDeleteType,
        message: 'Message scheduled for deletion.'
      });
    }

    if (deleteType === 'forEveryone') {
      if (!isSender && !isGroupAdmin) {
        return res.status(403).json({ success: false, message: 'Only sender or group admins can delete for everyone.' });
      }

      message.isDeletedForEveryone = true;
      message.content = 'This message was deleted';
      message.fileUrl = '';
      message.scheduledDeleteAt = null;
      message.scheduledDeleteType = null;
      message.scheduledDeleteBy = null;
      await message.save();

      if (io) {
        io.to(message.conversation.toString()).emit('message:deleted', {
          messageId: message._id,
          conversationId: message.conversation,
          forEveryone: true
        });
      }
    } else {
      // Delete for me
      if (!message.deletedFor.includes(currentUserId)) {
        message.deletedFor.push(currentUserId);
        await message.save();
      }
    }

    return res.json({ success: true, message: 'Message deleted successfully.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error deleting message.' });
  }
};

// @desc React to a message
// @route POST /api/messages/:id/react
const reactToMessage = async (req, res) => {
  try {
    const { id } = req.params;
    const { emoji } = req.body;
    const currentUserId = req.user._id;

    if (!emoji) {
      return res.status(400).json({ success: false, message: 'Emoji is required.' });
    }

    const message = await Message.findById(id);
    if (!message) {
      return res.status(404).json({ success: false, message: 'Message not found.' });
    }

    const existingReactionIndex = message.reactions.findIndex(
      (r) => r.user.toString() === currentUserId.toString() && r.emoji === emoji
    );

    if (existingReactionIndex > -1) {
      // Toggle off
      message.reactions.splice(existingReactionIndex, 1);
    } else {
      // Remove previous reaction from this user if any, and add new one
      message.reactions = message.reactions.filter((r) => r.user.toString() !== currentUserId.toString());
      message.reactions.push({ user: currentUserId, emoji, createdAt: new Date() });
    }

    await message.save();

    const populated = await Message.findById(message._id)
      .populate('sender', 'username nickname avatar status')
      .populate('reactions.user', 'username nickname');

    const io = req.app.get('io');
    if (io) {
      io.to(message.conversation.toString()).emit('message:reacted', {
        messageId: message._id,
        reactions: populated.reactions
      });
    }

    return res.json({ success: true, reactions: populated.reactions });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error reacting to message.' });
  }
};

// @desc Search messages in conversations
// @route GET /api/messages/search
const searchMessages = async (req, res) => {
  try {
    const { q, conversationId } = req.query;
    const currentUserId = req.user._id;

    if (!q || !q.trim()) {
      return res.status(400).json({ success: false, message: 'Search query is required.' });
    }

    const accessibleConversations = await Conversation.find({
      participants: currentUserId,
      deletedFor: { $ne: currentUserId }
    }).select('_id');

    const conversationIds = accessibleConversations.map((c) => c._id);

    const query = {
      conversation: conversationId ? conversationId : { $in: conversationIds },
      content: { $regex: q.trim(), $options: 'i' },
      isDeletedForEveryone: false,
      deletedFor: { $ne: currentUserId }
    };

    const messages = await Message.find(query)
      .sort({ createdAt: -1 })
      .limit(30)
      .populate('sender', 'username nickname avatar')
      .populate('conversation', 'type groupDetails');

    return res.json({ success: true, messages });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error searching messages.' });
  }
};

// @desc Get call history for the current user
// @route GET /api/messages/calls/history
const getCallHistory = async (req, res) => {
  try {
    const currentUserId = req.user._id;

    // Find all conversations user is a part of
    const userConversations = await Conversation.find({
      participants: currentUserId
    }).select('_id');

    const convIds = userConversations.map((c) => c._id);

    // Find all call messages in those conversations
    const callMessages = await Message.find({
      conversation: { $in: convIds },
      messageType: 'call',
      deletedFor: { $ne: currentUserId }
    })
      .sort({ createdAt: -1 })
      .limit(60)
      .populate('sender', 'username nickname avatar')
      .populate({
        path: 'conversation',
        select: 'type groupDetails participants isGroup otherUser',
        populate: {
          path: 'participants',
          select: 'username nickname avatar status lastSeen'
        }
      })
      .lean();

    return res.json({
      success: true,
      calls: callMessages
    });
  } catch (error) {
    console.error('[Get Call History Error]', error);
    return res.status(500).json({ success: false, message: 'Error retrieving call history.' });
  }
};

// @desc Delete call history items (selected or all) for the current user
// @route DELETE /api/messages/calls/history
const deleteCallHistory = async (req, res) => {
  try {
    const currentUserId = req.user._id;
    const { callIds, clearAll } = req.body || {};

    if (clearAll) {
      // Find all conversations user is a part of
      const userConversations = await Conversation.find({
        participants: currentUserId
      }).select('_id');
      const convIds = userConversations.map((c) => c._id);

      // Add currentUserId to deletedFor on all call messages in those conversations
      await Message.updateMany(
        {
          conversation: { $in: convIds },
          messageType: 'call',
          deletedFor: { $ne: currentUserId }
        },
        {
          $addToSet: { deletedFor: currentUserId }
        }
      );

      return res.json({ success: true, message: 'Call history cleared successfully.' });
    }

    if (!Array.isArray(callIds) || callIds.length === 0) {
      return res.status(400).json({ success: false, message: 'No call IDs provided.' });
    }

    // Add currentUserId to deletedFor for specified callIds
    await Message.updateMany(
      {
        _id: { $in: callIds },
        messageType: 'call'
      },
      {
        $addToSet: { deletedFor: currentUserId }
      }
    );

    return res.json({ success: true, message: 'Selected calls deleted successfully.' });
  } catch (error) {
    console.error('[Delete Call History Error]', error);
    return res.status(500).json({ success: false, message: 'Error deleting call history.' });
  }
};

// @desc Pin a message in conversation (Max 2 pins)
// @route POST /api/messages/:id/pin
const pinMessage = async (req, res) => {
  try {
    const { id: messageId } = req.params;
    const currentUserId = req.user._id;

    const message = await Message.findById(messageId);
    if (!message) {
      return res.status(404).json({ success: false, message: 'Message not found.' });
    }

    const conversation = await Conversation.findOne({
      _id: message.conversation,
      participants: currentUserId
    });
    if (!conversation) {
      return res.status(403).json({ success: false, message: 'Access denied to this conversation.' });
    }

    // In groups, check admin restriction if onlyAdminsCanMessage is enabled
    if (conversation.type === 'group' && conversation.groupDetails?.onlyAdminsCanMessage) {
      const isAdmin = conversation.groupDetails.admins?.some(a => a.toString() === currentUserId.toString());
      const isOwner = conversation.groupDetails.owner?.toString() === currentUserId.toString();
      if (!isAdmin && !isOwner) {
        return res.status(403).json({ success: false, message: 'Only group admins can pin messages.' });
      }
    }

    if (!conversation.pinnedMessages) {
      conversation.pinnedMessages = [];
    }

    const alreadyPinned = conversation.pinnedMessages.some(p => p.message.toString() === messageId.toString());
    if (alreadyPinned) {
      return res.status(400).json({ success: false, message: 'Message is already pinned.' });
    }

    // Max 2 pinned messages allowed per conversation: unpin oldest if needed
    if (conversation.pinnedMessages.length >= 2) {
      const unpinned = conversation.pinnedMessages.shift();
      await Message.findByIdAndUpdate(unpinned.message, { isPinned: false });
    }

    conversation.pinnedMessages.push({
      message: messageId,
      pinnedBy: currentUserId,
      pinnedAt: new Date()
    });

    message.isPinned = true;
    await message.save();
    await conversation.save();

    await conversation.populate([
      {
        path: 'pinnedMessages.message',
        populate: [
          { path: 'sender', select: 'username nickname avatar' },
          { path: 'replyTo', select: 'content sender' }
        ]
      },
      { path: 'pinnedMessages.pinnedBy', select: 'username nickname avatar' }
    ]);

    const io = req.app.get('io');
    if (io) {
      io.to(conversation._id.toString()).emit('message:pinned', {
        conversationId: conversation._id,
        pinnedMessages: conversation.pinnedMessages
      });
    }

    return res.json({
      success: true,
      message: 'Message pinned successfully.',
      pinnedMessages: conversation.pinnedMessages
    });
  } catch (error) {
    console.error('[Pin Message Error]', error);
    return res.status(500).json({ success: false, message: 'Error pinning message.' });
  }
};

// @desc Unpin a message in conversation
// @route DELETE /api/messages/:id/pin
const unpinMessage = async (req, res) => {
  try {
    const { id: messageId } = req.params;
    const currentUserId = req.user._id;

    const message = await Message.findById(messageId);
    if (!message) {
      return res.status(404).json({ success: false, message: 'Message not found.' });
    }

    const conversation = await Conversation.findOne({
      _id: message.conversation,
      participants: currentUserId
    });
    if (!conversation) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    conversation.pinnedMessages = (conversation.pinnedMessages || []).filter(
      p => p.message.toString() !== messageId.toString()
    );

    message.isPinned = false;
    await message.save();
    await conversation.save();

    await conversation.populate([
      {
        path: 'pinnedMessages.message',
        populate: [
          { path: 'sender', select: 'username nickname avatar' },
          { path: 'replyTo', select: 'content sender' }
        ]
      },
      { path: 'pinnedMessages.pinnedBy', select: 'username nickname avatar' }
    ]);

    const io = req.app.get('io');
    if (io) {
      io.to(conversation._id.toString()).emit('message:unpinned', {
        conversationId: conversation._id,
        pinnedMessages: conversation.pinnedMessages,
        unpinnedMessageId: messageId
      });
    }

    return res.json({
      success: true,
      message: 'Message unpinned successfully.',
      pinnedMessages: conversation.pinnedMessages
    });
  } catch (error) {
    console.error('[Unpin Message Error]', error);
    return res.status(500).json({ success: false, message: 'Error unpinning message.' });
  }
};

// @desc Get pinned messages for a conversation
// @route GET /api/messages/pins/:conversationId
const getPinnedMessages = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const currentUserId = req.user._id;

    const conversation = await Conversation.findOne({
      _id: conversationId,
      participants: currentUserId
    }).populate([
      {
        path: 'pinnedMessages.message',
        populate: [
          { path: 'sender', select: 'username nickname avatar' },
          { path: 'replyTo', select: 'content sender' }
        ]
      },
      { path: 'pinnedMessages.pinnedBy', select: 'username nickname avatar' }
    ]);

    if (!conversation) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    return res.json({
      success: true,
      pinnedMessages: conversation.pinnedMessages || []
    });
  } catch (error) {
    console.error('[Get Pinned Messages Error]', error);
    return res.status(500).json({ success: false, message: 'Error fetching pinned messages.' });
  }
};

// @desc Create a new in-chat poll
// @route POST /api/messages/:conversationId/poll
const createPoll = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const { question, options, allowsMultiple = false, isAnonymous = false, expiresAt } = req.body;
    const currentUserId = req.user._id;

    if (!question || !question.trim()) {
      return res.status(400).json({ success: false, message: 'Poll question is required.' });
    }

    const validOptions = (Array.isArray(options) ? options : [])
      .map(o => (typeof o === 'string' ? o.trim() : o?.text?.trim()))
      .filter(Boolean);

    if (validOptions.length < 2) {
      return res.status(400).json({ success: false, message: 'A poll must have at least 2 options.' });
    }

    const conversation = await Conversation.findOne({
      _id: conversationId,
      participants: currentUserId
    });
    if (!conversation) {
      return res.status(403).json({ success: false, message: 'Access denied to conversation.' });
    }

    // Check admin restrictions for group chats
    if (conversation.type === 'group' && conversation.groupDetails?.onlyAdminsCanMessage) {
      const isAdmin = conversation.groupDetails.admins?.some(a => a.toString() === currentUserId.toString());
      const isOwner = conversation.groupDetails.owner?.toString() === currentUserId.toString();
      if (!isAdmin && !isOwner) {
        return res.status(403).json({ success: false, message: 'Only admins can create polls in this group.' });
      }
    }

    const pollData = {
      question: question.trim(),
      options: validOptions.map(text => ({ text, votes: [] })),
      allowsMultiple: !!allowsMultiple,
      isAnonymous: !!isAnonymous,
      expiresAt: expiresAt ? new Date(expiresAt) : null,
      isClosed: false
    };

    const message = await Message.create({
      conversation: conversationId,
      sender: currentUserId,
      content: `📊 Poll: ${question.trim()}`,
      messageType: 'poll',
      poll: pollData,
      readBy: [{ user: currentUserId, readAt: new Date() }],
      deliveredTo: [{ user: currentUserId, deliveredAt: new Date() }]
    });

    conversation.lastMessage = message._id;
    if (!conversation.unreadCounts) conversation.unreadCounts = new Map();
    conversation.participants.forEach(pId => {
      if (pId.toString() !== currentUserId.toString()) {
        const c = conversation.unreadCounts.get(pId.toString()) || 0;
        conversation.unreadCounts.set(pId.toString(), c + 1);
      }
    });
    conversation.deletedFor = [];
    await conversation.save();

    const populated = await Message.findById(message._id)
      .populate('sender', 'username nickname avatar status')
      .populate('poll.options.votes', 'username nickname avatar');

    const io = req.app.get('io');
    if (io) {
      io.to(conversationId.toString()).emit('message:received', populated);
    }

    return res.status(201).json({
      success: true,
      message: populated
    });
  } catch (error) {
    console.error('[Create Poll Error]', error);
    return res.status(500).json({ success: false, message: 'Error creating poll.' });
  }
};

// @desc Vote on a poll option
// @route POST /api/messages/:id/poll/vote
const votePoll = async (req, res) => {
  try {
    const { id: messageId } = req.params;
    const { optionIndex } = req.body;
    const currentUserId = req.user._id;

    // --- Pre-flight checks (non-atomic read is fine here) ---
    const preCheck = await Message.findById(messageId).select('messageType poll conversation');
    if (!preCheck || preCheck.messageType !== 'poll' || !preCheck.poll) {
      return res.status(404).json({ success: false, message: 'Poll message not found.' });
    }

    const conversation = await Conversation.findOne({
      _id: preCheck.conversation,
      participants: currentUserId
    });
    if (!conversation) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    if (preCheck.poll.isClosed) {
      return res.status(400).json({ success: false, message: 'This poll is closed.' });
    }

    if (preCheck.poll.expiresAt && new Date() > new Date(preCheck.poll.expiresAt)) {
      await Message.findByIdAndUpdate(messageId, { 'poll.isClosed': true });
      return res.status(400).json({ success: false, message: 'This poll has expired.' });
    }

    if (optionIndex === undefined || optionIndex < 0 || optionIndex >= preCheck.poll.options.length) {
      return res.status(400).json({ success: false, message: 'Invalid poll option.' });
    }

    // --- Atomic update to prevent race conditions ---
    const wasOnTarget = preCheck.poll.options[optionIndex].votes.some(
      v => v.toString() === currentUserId.toString()
    );

    if (preCheck.poll.allowsMultiple) {
      // Multiple choice: toggle only the clicked option
      if (wasOnTarget) {
        await Message.findByIdAndUpdate(messageId, {
          $pull: { [`poll.options.${optionIndex}.votes`]: currentUserId }
        });
      } else {
        await Message.findByIdAndUpdate(messageId, {
          $push: { [`poll.options.${optionIndex}.votes`]: currentUserId }
        });
      }
    } else {
      // Single vote: atomically pull from ALL options, then push to target (unless toggling off)
      const pullUpdate = {};
      preCheck.poll.options.forEach((_, idx) => {
        pullUpdate[`poll.options.${idx}.votes`] = currentUserId;
      });
      await Message.findByIdAndUpdate(messageId, { $pull: pullUpdate });

      if (!wasOnTarget) {
        await Message.findByIdAndUpdate(messageId, {
          $push: { [`poll.options.${optionIndex}.votes`]: currentUserId }
        });
      }
    }

    // Step 4: Fetch the final (atomic) state and populate
    const populated = await Message.findById(messageId)
      .populate('sender', 'username nickname avatar status')
      .populate('poll.options.votes', 'username nickname avatar');

    const io = req.app.get('io');
    if (io) {
      io.to(preCheck.conversation.toString()).emit('poll:updated', {
        messageId: populated._id,
        conversationId: preCheck.conversation,
        poll: populated.poll
      });
    }

    return res.json({
      success: true,
      message: populated
    });
  } catch (error) {
    console.error('[Vote Poll Error]', error);
    return res.status(500).json({ success: false, message: 'Error casting vote on poll.' });
  }
};

// @desc Close a poll
// @route POST /api/messages/:id/poll/close
const closePoll = async (req, res) => {
  try {
    const { id: messageId } = req.params;
    const currentUserId = req.user._id;

    const message = await Message.findById(messageId);
    if (!message || message.messageType !== 'poll') {
      return res.status(404).json({ success: false, message: 'Poll message not found.' });
    }

    const conversation = await Conversation.findOne({
      _id: message.conversation,
      participants: currentUserId
    });
    if (!conversation) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    const isCreator = message.sender.toString() === currentUserId.toString();
    const isGroupAdmin = conversation.type === 'group' && (
      conversation.groupDetails?.admins?.some(a => a.toString() === currentUserId.toString()) ||
      conversation.groupDetails?.owner?.toString() === currentUserId.toString()
    );

    if (!isCreator && !isGroupAdmin && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Only the creator or an admin can close this poll.' });
    }

    message.poll.isClosed = true;
    await message.save();

    const populated = await Message.findById(message._id)
      .populate('sender', 'username nickname avatar status')
      .populate('poll.options.votes', 'username nickname avatar');

    const io = req.app.get('io');
    if (io) {
      io.to(message.conversation.toString()).emit('poll:updated', {
        messageId: message._id,
        conversationId: message.conversation,
        poll: populated.poll
      });
    }

    return res.json({
      success: true,
      message: populated
    });
  } catch (error) {
    console.error('[Close Poll Error]', error);
    return res.status(500).json({ success: false, message: 'Error closing poll.' });
  }
};

// @desc Forward one or more messages to conversations or users
// @route POST /api/messages/forward
const forwardMessages = async (req, res) => {
  try {
    const currentUserId = req.user._id;
    const { items = [], messageIds = [], targetConversationIds = [], targetUserIds = [] } = req.body;

    const normalizedItems = Array.isArray(items) && items.length > 0
      ? items
      : (Array.isArray(messageIds) ? messageIds.map((id) => ({ messageId: id })) : []);

    if (normalizedItems.length === 0) {
      return res.status(400).json({ success: false, message: 'No messages selected to forward.' });
    }

    const convTargets = Array.isArray(targetConversationIds) ? [...new Set(targetConversationIds.map(String))] : [];
    const userTargets = Array.isArray(targetUserIds) ? [...new Set(targetUserIds.map(String))] : [];

    if (convTargets.length === 0 && userTargets.length === 0) {
      return res.status(400).json({ success: false, message: 'Please select at least one recipient or chat.' });
    }

    const requestedIds = normalizedItems.map((it) => it.messageId).filter(Boolean);
    const contentOverrideMap = new Map(
      normalizedItems.map((it) => [String(it.messageId), typeof it.content === 'string' ? it.content : null])
    );

    const sourceMessages = await Message.find({ _id: { $in: requestedIds } }).sort({ createdAt: 1 });
    if (sourceMessages.length === 0) {
      return res.status(404).json({ success: false, message: 'Selected messages not found.' });
    }

    // Verify user participates in all source conversations
    const sourceConvIds = [...new Set(sourceMessages.map((m) => m.conversation.toString()))];
    const allowedSourceConvs = await Conversation.find({
      _id: { $in: sourceConvIds },
      participants: currentUserId
    }).select('_id');
    const allowedSourceSet = new Set(allowedSourceConvs.map((c) => c._id.toString()));

    const validSources = sourceMessages.filter(
      (m) => allowedSourceSet.has(m.conversation.toString()) && !m.isDeletedForEveryone
    );
    if (validSources.length === 0) {
      return res.status(403).json({ success: false, message: 'You cannot forward these messages.' });
    }

    // Resolve all target conversations
    const targetConversations = [];
    const seenConvIds = new Set();

    if (convTargets.length > 0) {
      const existingConvs = await Conversation.find({
        _id: { $in: convTargets },
        participants: currentUserId
      });
      for (const conv of existingConvs) {
        if (!seenConvIds.has(conv._id.toString())) {
          seenConvIds.add(conv._id.toString());
          targetConversations.push(conv);
        }
      }
    }

    for (const targetUserId of userTargets) {
      if (targetUserId === currentUserId.toString()) continue;
      const recipient = await User.findById(targetUserId).select('_id isBanned isDeactivated');
      if (!recipient || recipient.isBanned || recipient.isDeactivated) continue;

      const isBlocked = await Block.findOne({
        $or: [
          { blocker: currentUserId, blocked: targetUserId },
          { blocker: targetUserId, blocked: currentUserId }
        ]
      });
      if (isBlocked) continue;

      let privConv = await Conversation.findOne({
        type: 'private',
        participants: { $all: [currentUserId, targetUserId], $size: 2 }
      });

      if (!privConv) {
        privConv = await Conversation.create({
          type: 'private',
          participants: [currentUserId, targetUserId],
          isEncrypted: true,
          unreadCounts: {
            [currentUserId.toString()]: 0,
            [targetUserId.toString()]: 0
          }
        });
      }

      if (!seenConvIds.has(privConv._id.toString())) {
        seenConvIds.add(privConv._id.toString());
        targetConversations.push(privConv);
      }
    }

    const io = req.app.get('io');
    const createdMessages = [];

    for (const targetConv of targetConversations) {
      // Check block for private convs
      if (targetConv.type === 'private') {
        const otherId = targetConv.participants.find((p) => p.toString() !== currentUserId.toString());
        if (otherId) {
          const isBlocked = await Block.findOne({
            $or: [
              { blocker: currentUserId, blocked: otherId },
              { blocker: otherId, blocked: currentUserId }
            ]
          });
          if (isBlocked) continue;
        }
      }

      // Check admin-only restriction for groups
      if (targetConv.type === 'group' && targetConv.groupDetails?.onlyAdminsCanMessage) {
        const isAdmin = targetConv.groupDetails.admins?.some((a) => a.toString() === currentUserId.toString());
        const isOwner = targetConv.groupDetails.owner?.toString() === currentUserId.toString();
        if (!isAdmin && !isOwner) continue;
      }

      if (!targetConv.unreadCounts) targetConv.unreadCounts = new Map();

      for (const src of validSources) {
        const overrideText = contentOverrideMap.get(src._id.toString());
        const forwardContent = overrideText !== null && overrideText !== undefined
          ? overrideText
          : (src.messageType === 'poll' ? `[Poll] ${src.poll?.question || ''}`.trim() : src.content || '');

        const forwardType = ['text', 'image', 'video', 'file', 'audio'].includes(src.messageType)
          ? src.messageType
          : 'text';

        const hasValidStoryReply = Boolean(
          src.storyReply?.statusId || src.storyReply?.storyText || src.storyReply?.storyMediaUrl
        );

        const created = await Message.create({
          conversation: targetConv._id,
          sender: currentUserId,
          content: forwardContent,
          isEncrypted: false,
          encryptionMetadata: {},
          messageType: forwardType,
          fileUrl: src.fileUrl || '',
          fileName: src.fileName || '',
          fileSize: src.fileSize || 0,
          fileMimeType: src.fileMimeType || '',
          forwardFrom: src._id,
          ...(hasValidStoryReply ? { storyReply: src.storyReply } : { storyReply: undefined }),
          readBy: [{ user: currentUserId, readAt: new Date() }],
          deliveredTo: [{ user: currentUserId, deliveredAt: new Date() }]
        });

        targetConv.lastMessage = created._id;
        targetConv.participants.forEach((pId) => {
          if (pId.toString() !== currentUserId.toString()) {
            const cur = targetConv.unreadCounts.get(pId.toString()) || 0;
            targetConv.unreadCounts.set(pId.toString(), cur + 1);
          }
        });

        const populated = await Message.findById(created._id)
          .populate('sender', 'username nickname avatar status');

        createdMessages.push(populated);

        if (io) {
          const convIdStr = targetConv._id.toString();
          io.to(convIdStr).emit('message:received', populated);
          io.to(convIdStr).emit('message:new', populated);
          targetConv.participants.forEach((pId) => {
            const userRoom = `user:${pId.toString()}`;
            io.to(userRoom).emit('message:received', populated);
            io.to(userRoom).emit('message:new', populated);
            io.to(userRoom).emit('conversation:updated', {
              conversationId: convIdStr,
              lastMessage: populated,
              unreadCounts: Object.fromEntries(targetConv.unreadCounts)
            });
          });
        }
      }

      targetConv.deletedFor = [];
      await targetConv.save();
    }

    return res.status(201).json({
      success: true,
      forwardedCount: createdMessages.length,
      targetCount: targetConversations.length
    });
  } catch (error) {
    console.error('[Forward Messages Error]', error);
    return res.status(500).json({ success: false, message: 'Error forwarding messages.' });
  }
};

module.exports = {
  getMessages,
  sendMessage,
  forwardMessages,
  editMessage,
  deleteMessage,
  reactToMessage,
  searchMessages,
  getCallHistory,
  deleteCallHistory,
  pinMessage,
  unpinMessage,
  getPinnedMessages,
  createPoll,
  votePoll,
  closePoll
};

