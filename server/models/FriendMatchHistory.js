const mongoose = require('mongoose');

const friendMatchHistorySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    recommendedUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    action: {
      type: String,
      enum: ['shown', 'skipped', 'requested', 'accepted'],
      required: true,
      default: 'shown'
    }
  },
  { timestamps: true }
);

friendMatchHistorySchema.index({ userId: 1, recommendedUserId: 1 });
friendMatchHistorySchema.index({ userId: 1, action: 1 });

module.exports = mongoose.model('FriendMatchHistory', friendMatchHistorySchema);
