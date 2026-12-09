const mongoose = require('mongoose');

const businessMemberSchema = new mongoose.Schema(
  {
    business: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    role: {
      type: String,
      enum: ['owner', 'staff'],
      default: 'staff'
    },
    title: {
      type: String,
      trim: true,
      default: 'Staff Member'
    },
    status: {
      type: String,
      enum: ['active', 'invited', 'suspended'],
      default: 'active'
    },
    permissions: {
      dashboard: { type: Boolean, default: true },
      customers: { type: Boolean, default: false },
      products: { type: Boolean, default: false },
      inventory: { type: Boolean, default: false },
      billing: { type: Boolean, default: false },
      invoices: { type: Boolean, default: false },
      payments: { type: Boolean, default: false },
      announcements: { type: Boolean, default: false },
      stories: { type: Boolean, default: false },
      reports: { type: Boolean, default: false },
      settings: { type: Boolean, default: false },
      staff: { type: Boolean, default: false }
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    }
  },
  { timestamps: true }
);

businessMemberSchema.index({ business: 1, user: 1 }, { unique: true });

module.exports = mongoose.model('BusinessMember', businessMemberSchema);
