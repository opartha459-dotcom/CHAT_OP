const mongoose = require('mongoose');

const entityDataRequestSchema = new mongoose.Schema(
  {
    entityType: {
      type: String,
      enum: ['business', 'group'],
      required: true,
      index: true
    },
    business: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      default: null,
      index: true
    },
    group: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      default: null,
      index: true
    },
    entityName: {
      type: String,
      default: ''
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    durationPreset: {
      type: String,
      enum: ['all', '1_month', '3_months', '6_months', '1_year', '2_years', 'custom'],
      default: '1_year'
    },
    dateFrom: {
      type: Date,
      default: null
    },
    dateTo: {
      type: Date,
      default: null
    },
    requestedCategories: {
      type: [String],
      default: []
    },
    reason: {
      type: String,
      default: '',
      maxlength: 500
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
      index: true
    },
    adminNote: {
      type: String,
      default: ''
    },
    decidedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    decidedAt: {
      type: Date,
      default: null
    },
    deliveredAt: {
      type: Date,
      default: null
    },
    deliverySummary: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    }
  },
  { timestamps: true }
);

entityDataRequestSchema.index({ entityType: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('EntityDataRequest', entityDataRequestSchema);
