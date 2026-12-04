const mongoose = require('mongoose');
const FriendRequest = require('../models/FriendRequest');
const FriendMatchHistory = require('../models/FriendMatchHistory');
const User = require('../models/User');
const Block = require('../models/Block');
const Conversation = require('../models/Conversation');
const Notification = require('../models/Notification');

const USER_PUBLIC_FIELDS = '_id username nickname avatar bio';

function isValidId(id) {
  return Boolean(id && mongoose.Types.ObjectId.isValid(id));
}

function formatUserCard(u) {
  if (!u) return null;
  return {
    _id: u._id,
    username: u.username,
    displayName: u.nickname || u.username,
    avatarUrl: u.avatar || null,
    bio: u.bio || ''
  };
}

async function ensurePrivateConversation(io, userAId, userBId) {
  let conversation = await Conversation.findOne({
    type: 'private',
    participants: { $all: [userAId, userBId], $size: 2 }
  })
    .populate('participants', 'username nickname avatar status lastSeen')
    .populate('lastMessage');

  if (!conversation) {
    conversation = await Conversation.create({
      type: 'private',
      participants: [userAId, userBId]
    });
    conversation = await Conversation.findById(conversation._id)
      .populate('participants', 'username nickname avatar status lastSeen')
      .populate('lastMessage');
  }

  if (io && conversation) {
    const payload = { conversationId: conversation._id, conversation };
    io.to(`user:${userAId.toString()}`).emit('conversation:updated', payload);
    io.to(`user:${userBId.toString()}`).emit('conversation:updated', payload);
  }

  return conversation;
}

// POST /api/friends/request/:userId  (and POST /api/users/:id/friend-request)
const sendFriendRequest = async (req, res) => {
  try {
    const myId = req.user._id;
    const recipientId = req.params.userId || req.params.id || req.body.recipientId;

    if (!isValidId(recipientId)) {
      return res.status(400).json({ success: false, message: 'Invalid user ID.' });
    }
    if (recipientId.toString() === myId.toString()) {
      return res.status(400).json({ success: false, message: 'Cannot send a friend request to yourself.' });
    }

    const [recipient, blocked] = await Promise.all([
      User.findOne({
        _id: recipientId,
        isBanned: { $ne: true },
        isDeactivated: { $ne: true },
        'deletionStatus.isDeleted': { $ne: true }
      })
        .select(USER_PUBLIC_FIELDS)
        .lean(),
      Block.exists({
        $or: [
          { blocker: myId, blocked: recipientId },
          { blocker: recipientId, blocked: myId }
        ]
      })
    ]);

    if (!recipient) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    if (blocked) {
      return res.status(403).json({ success: false, message: 'Cannot send friend request to this user.' });
    }

    const io = req.app.get('io');

    // Check existing relationship in either direction
    const existingList = await FriendRequest.find({
      $or: [
        { sender: myId, recipient: recipientId },
        { sender: recipientId, recipient: myId }
      ]
    });

    const alreadyAccepted = existingList.find((r) => r.status === 'accepted');
    if (alreadyAccepted) {
      return res.json({ success: true, status: 'accepted', alreadyFriends: true });
    }

    // If the other user already sent us a pending request, auto-accept it!
    const reversePending = existingList.find(
      (r) => r.sender.toString() === recipientId.toString() && r.status === 'pending'
    );
    if (reversePending) {
      reversePending.status = 'accepted';
      await reversePending.save();

      await Promise.all([
        FriendMatchHistory.findOneAndUpdate(
          { userId: myId, recommendedUserId: recipientId },
          { action: 'accepted' },
          { upsert: true }
        ),
        FriendMatchHistory.findOneAndUpdate(
          { userId: recipientId, recommendedUserId: myId },
          { action: 'accepted' },
          { upsert: true }
        )
      ]);

      const conversation = await ensurePrivateConversation(io, myId, recipientId);

      if (io) {
        const acceptPayload = {
          requestId: reversePending._id,
          senderId: recipientId.toString(),
          recipientId: myId.toString(),
          acceptedBy: formatUserCard(req.user),
          conversationId: conversation?._id
        };
        io.to(`user:${recipientId.toString()}`).emit('friend:request_accepted', acceptPayload);
        io.to(`user:${myId.toString()}`).emit('friend:request_accepted', acceptPayload);
      }

      return res.json({
        success: true,
        status: 'accepted',
        autoAccepted: true,
        request: reversePending,
        conversation
      });
    }

    // Upsert outgoing request (cleanly re-opens if previously cancelled or declined)
    const request = await FriendRequest.findOneAndUpdate(
      { sender: myId, recipient: recipientId },
      { status: 'pending' },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    await FriendMatchHistory.findOneAndUpdate(
      { userId: myId, recommendedUserId: recipientId },
      { action: 'requested' },
      { upsert: true }
    );

    try {
      await Notification.create({
        recipient: recipientId,
        sender: myId,
        type: 'friend_request',
        title: 'New Friend Request',
        content: `${req.user.nickname || req.user.username} sent you a friend request.`,
        link: '/friend-match'
      });
    } catch (notifErr) {
      console.warn('[friendRequest] notification create skipped:', notifErr.message);
    }

    if (io) {
      io.to(`user:${recipientId.toString()}`).emit('friend:request_received', {
        requestId: request._id,
        sender: formatUserCard(req.user),
        createdAt: request.createdAt || new Date().toISOString()
      });
    }

    return res.json({ success: true, status: 'pending', request });
  } catch (err) {
    console.error('[friendRequest] sendFriendRequest:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// POST /api/friends/accept/:id (accepts by sender userId OR FriendRequest _id)
const acceptFriendRequest = async (req, res) => {
  try {
    const myId = req.user._id;
    const paramId = req.params.id || req.params.userId;
    if (!isValidId(paramId)) {
      return res.status(400).json({ success: false, message: 'Invalid ID.' });
    }

    const request = await FriendRequest.findOne({
      recipient: myId,
      status: 'pending',
      $or: [{ sender: paramId }, { _id: paramId }]
    });

    if (!request) {
      const already = await FriendRequest.findOne({
        $or: [
          { sender: paramId, recipient: myId, status: 'accepted' },
          { sender: myId, recipient: paramId, status: 'accepted' },
          { _id: paramId, status: 'accepted' }
        ]
      }).lean();
      if (already) {
        return res.json({ success: true, status: 'accepted', alreadyFriends: true });
      }
      return res.status(404).json({ success: false, message: 'Friend request not found or already handled.' });
    }

    request.status = 'accepted';
    await request.save();

    const senderId = request.sender;
    await Promise.all([
      FriendMatchHistory.findOneAndUpdate(
        { userId: myId, recommendedUserId: senderId },
        { action: 'accepted' },
        { upsert: true }
      ),
      FriendMatchHistory.findOneAndUpdate(
        { userId: senderId, recommendedUserId: myId },
        { action: 'accepted' },
        { upsert: true }
      )
    ]);

    const io = req.app.get('io');
    const conversation = await ensurePrivateConversation(io, myId, senderId);

    if (io) {
      const acceptPayload = {
        requestId: request._id,
        senderId: senderId.toString(),
        recipientId: myId.toString(),
        acceptedBy: formatUserCard(req.user),
        conversationId: conversation?._id
      };
      io.to(`user:${senderId.toString()}`).emit('friend:request_accepted', acceptPayload);
      io.to(`user:${myId.toString()}`).emit('friend:request_accepted', acceptPayload);
    }

    return res.json({ success: true, status: 'accepted', request, conversation });
  } catch (err) {
    console.error('[friendRequest] acceptFriendRequest:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// POST /api/friends/decline/:id (recipient declines incoming request by senderId OR requestId)
const declineFriendRequest = async (req, res) => {
  try {
    const myId = req.user._id;
    const paramId = req.params.id || req.params.userId;
    if (!isValidId(paramId)) {
      return res.status(400).json({ success: false, message: 'Invalid ID.' });
    }

    const request = await FriendRequest.findOne({
      recipient: myId,
      status: 'pending',
      $or: [{ sender: paramId }, { _id: paramId }]
    });

    if (!request) {
      return res.status(404).json({ success: false, message: 'Pending friend request not found.' });
    }

    const senderId = request.sender;
    request.status = 'declined';
    await request.save();

    // Revert sender's FriendMatchHistory 'requested' state so everything returns to normal
    await FriendMatchHistory.deleteOne({
      userId: senderId,
      recommendedUserId: myId,
      action: 'requested'
    });

    const io = req.app.get('io');
    if (io) {
      const payload = {
        requestId: request._id,
        senderId: senderId.toString(),
        recipientId: myId.toString(),
        reason: 'declined'
      };
      io.to(`user:${senderId.toString()}`).emit('friend:request_cancelled', payload);
      io.to(`user:${myId.toString()}`).emit('friend:request_cancelled', payload);
    }

    return res.json({ success: true, status: 'declined' });
  } catch (err) {
    console.error('[friendRequest] declineFriendRequest:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// DELETE /api/friends/request/:id  &  POST /api/friends/cancel/:id (sender cancels outgoing request)
const cancelFriendRequest = async (req, res) => {
  try {
    const myId = req.user._id;
    const paramId = req.params.id || req.params.userId;
    if (!isValidId(paramId)) {
      return res.status(400).json({ success: false, message: 'Invalid ID.' });
    }

    const request = await FriendRequest.findOne({
      sender: myId,
      status: 'pending',
      $or: [{ recipient: paramId }, { _id: paramId }]
    });

    if (!request) {
      return res.status(404).json({ success: false, message: 'Pending outgoing request not found.' });
    }

    const recipientId = request.recipient;
    request.status = 'cancelled';
    await request.save();

    // Revert sender's FriendMatchHistory 'requested' state so both users return to normal
    await FriendMatchHistory.deleteOne({
      userId: myId,
      recommendedUserId: recipientId,
      action: 'requested'
    });

    const io = req.app.get('io');
    if (io) {
      const payload = {
        requestId: request._id,
        senderId: myId.toString(),
        recipientId: recipientId.toString(),
        reason: 'cancelled'
      };
      io.to(`user:${recipientId.toString()}`).emit('friend:request_cancelled', payload);
      io.to(`user:${myId.toString()}`).emit('friend:request_cancelled', payload);
    }

    return res.json({ success: true, status: 'cancelled' });
  } catch (err) {
    console.error('[friendRequest] cancelFriendRequest:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// GET /api/friends/requests/incoming?page=1&limit=20
const getIncomingRequests = async (req, res) => {
  try {
    const myId = req.user._id;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter = { recipient: myId, status: 'pending' };
    const [docs, total] = await Promise.all([
      FriendRequest.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('sender', USER_PUBLIC_FIELDS)
        .lean(),
      FriendRequest.countDocuments(filter)
    ]);

    const requests = docs
      .filter((d) => d.sender)
      .map((d) => ({
        _id: d._id,
        sender: formatUserCard(d.sender),
        createdAt: d.createdAt
      }));

    return res.json({
      success: true,
      requests,
      total,
      page,
      hasMore: skip + docs.length < total
    });
  } catch (err) {
    console.error('[friendRequest] getIncomingRequests:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// GET /api/friends/requests/outgoing?page=1&limit=20
const getOutgoingRequests = async (req, res) => {
  try {
    const myId = req.user._id;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter = { sender: myId, status: 'pending' };
    const [docs, total] = await Promise.all([
      FriendRequest.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('recipient', USER_PUBLIC_FIELDS)
        .lean(),
      FriendRequest.countDocuments(filter)
    ]);

    const requests = docs
      .filter((d) => d.recipient)
      .map((d) => ({
        _id: d._id,
        recipient: formatUserCard(d.recipient),
        createdAt: d.createdAt
      }));

    return res.json({
      success: true,
      requests,
      total,
      page,
      hasMore: skip + docs.length < total
    });
  } catch (err) {
    console.error('[friendRequest] getOutgoingRequests:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// GET /api/friends/requests/counts
const getRequestCounts = async (req, res) => {
  try {
    const myId = req.user._id;
    const [incoming, outgoing] = await Promise.all([
      FriendRequest.countDocuments({ recipient: myId, status: 'pending' }),
      FriendRequest.countDocuments({ sender: myId, status: 'pending' })
    ]);
    return res.json({ success: true, incoming, outgoing });
  } catch (err) {
    console.error('[friendRequest] getRequestCounts:', err);
    return res.status(500).json({ success: false, message: 'Server error.' });
  }
};

module.exports = {
  sendFriendRequest,
  acceptFriendRequest,
  declineFriendRequest,
  cancelFriendRequest,
  getIncomingRequests,
  getOutgoingRequests,
  getRequestCounts
};
