const mongoose = require('mongoose');

const businessStorySchema = new mongoose.Schema(
  {
    business: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true
    },
    mediaType: {
      type: String,
      enum: ['text', 'image', 'video', 'image-grid'],
      default: 'text'
    },
    mediaUrl: {
      type: String,
      default: ''
    },
    backgroundImageUrl: {
      type: String,
      default: ''
    },
    spriteGrid: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    mediaTransform: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    storyLayout: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    audio: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    hasPoll: {
      type: Boolean,
      default: false
    },
    poll: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    text: {
      type: String,
      trim: true,
      maxlength: 600,
      default: ''
    },
    richText: {
      type: String,
      default: ''
    },
    style: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    backgroundColor: {
      type: String,
      default: '#1e1b4b'
    },
    offerBadge: {
      type: String,
      trim: true,
      default: ''
    },
    visibility: {
      type: String,
      enum: ['only_customers', 'customers', 'customers_and_staff', 'staff', 'public'],
      default: 'only_customers'
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true
    },
    views: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        viewedAt: { type: Date, default: Date.now }
      }
    ],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true
    },
    deletedAt: {
      type: Date,
      default: null
    },
    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    }
  },
  { timestamps: true }
);

businessStorySchema.index({ business: 1, expiresAt: 1, createdAt: -1 });

module.exports = mongoose.model('BusinessStory', businessStorySchema);
