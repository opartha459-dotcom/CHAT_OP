const mongoose = require('mongoose');

const friendRequestSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'declined', 'cancelled'],
      default: 'pending'
    }
  },
  { timestamps: true }
);

// Unique directed pair — prevents duplicate request documents at scale
friendRequestSchema.index({ sender: 1, recipient: 1 }, { unique: true });
// Fast paginated queries for incoming & outgoing pending requests
friendRequestSchema.index({ recipient: 1, status: 1, createdAt: -1 });
friendRequestSchema.index({ sender: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('FriendRequest', friendRequestSchema);
