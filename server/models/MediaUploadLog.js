const mongoose = require('mongoose');

const mediaUploadLogSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    mediaType: {
      type: String,
      enum: ['image', 'video'],
      required: true
    },
    scope: {
      type: String,
      enum: ['user', 'business', 'official'],
      default: 'user'
    },
    isOfficial: {
      type: Boolean,
      default: false
    },
    durationSeconds: {
      type: Number,
      default: 0
    },
    fileSize: {
      type: Number,
      default: 0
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

mediaUploadLogSchema.index({ user: 1, mediaType: 1, isOfficial: 1, createdAt: -1 });

module.exports = mongoose.model('MediaUploadLog', mediaUploadLogSchema);
