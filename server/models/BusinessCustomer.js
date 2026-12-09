const mongoose = require('mongoose');

const businessCustomerSchema = new mongoose.Schema(
  {
    business: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true
    },
    linkedUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },
    mobile: {
      type: String,
      trim: true,
      default: ''
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: ''
    },
    billingAddress: {
      type: String,
      trim: true,
      default: ''
    },
    state: {
      type: String,
      trim: true,
      default: ''
    },
    stateCode: {
      type: String,
      trim: true,
      default: ''
    },
    pinCode: {
      type: String,
      trim: true,
      default: ''
    },
    gstin: {
      type: String,
      trim: true,
      uppercase: true,
      default: ''
    },
    customerType: {
      type: String,
      enum: ['retail', 'wholesale', 'corporate', 'registered_gst', 'unregistered', 'vip'],
      default: 'retail'
    },
    membershipStatus: {
      type: String,
      enum: ['active', 'pending_approval', 'invited', 'removed'],
      default: 'active'
    },
    notes: {
      type: String,
      trim: true,
      default: ''
    },
    totalPurchases: {
      type: Number,
      default: 0
    },
    totalPaid: {
      type: Number,
      default: 0
    },
    outstandingBalance: {
      type: Number,
      default: 0
    },
    lastBilledAt: {
      type: Date,
      default: null
    }
  },
  { timestamps: true }
);

businessCustomerSchema.index({ business: 1, name: 1 });
businessCustomerSchema.index({ business: 1, mobile: 1 });
businessCustomerSchema.index({ business: 1, linkedUser: 1 });

module.exports = mongoose.model('BusinessCustomer', businessCustomerSchema);
