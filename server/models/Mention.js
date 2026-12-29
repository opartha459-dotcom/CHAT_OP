const mongoose = require('mongoose');

const mentionSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true
    },
    isOfficialMention: {
      type: Boolean,
      default: false,
      index: true
    },
    contextType: {
      type: String,
      enum: ['chat', 'story', 'official_story'],
      default: 'chat'
    },
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      default: null
    },
    storyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Status',
      default: null
    },
    // Privacy-safe single snippet of the mention only (never full conversation history)
    preview: {
      type: String,
      maxlength: 260,
      default: ''
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true
    },
    readAt: {
      type: Date,
      default: null
    }
  },
  { timestamps: true }
);

mentionSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });
mentionSchema.index({ isOfficialMention: 1, isRead: 1, createdAt: -1 });

module.exports = mongoose.model('Mention', mentionSchema);
