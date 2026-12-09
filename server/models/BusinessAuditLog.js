const mongoose = require('mongoose');

const businessAuditLogSchema = new mongoose.Schema(
  {
    business: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    action: {
      type: String,
      required: true
    },
    entityType: {
      type: String,
      default: 'business'
    },
    entityId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null
    },
    details: {
      type: String,
      default: ''
    }
  },
  { timestamps: true }
);

businessAuditLogSchema.index({ business: 1, createdAt: -1 });

module.exports = mongoose.model('BusinessAuditLog', businessAuditLogSchema);
