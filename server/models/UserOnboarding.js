const mongoose = require('mongoose');

const fieldOverrideSchema = new mongoose.Schema(
  {
    fieldKey: { type: String, required: true, trim: true, lowercase: true },
    enabled: { type: Boolean, default: null },
    visible: { type: Boolean, default: null },
    required: { type: Boolean, default: null },
    deadline: { type: Date, default: null },
    status: {
      type: String,
      enum: ['pending', 'submitted', 'approved', 'rejected'],
      default: 'pending'
    },
    adminNote: { type: String, default: '', trim: true }
  },
  { _id: false }
);

const userOnboardingSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true
    },
    values: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    userOverrides: {
      type: [fieldOverrideSchema],
      default: []
    },
    lastSavedStep: {
      type: Number,
      default: 1
    },
    isCompleted: {
      type: Boolean,
      default: false,
      index: true
    },
    completedAt: {
      type: Date,
      default: null
    },
    auditLogs: [
      {
        actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        action: { type: String, required: true },
        details: { type: String, default: '' },
        createdAt: { type: Date, default: Date.now }
      }
    ]
  },
  { timestamps: true }
);

module.exports = mongoose.model('UserOnboarding', userOnboardingSchema);
