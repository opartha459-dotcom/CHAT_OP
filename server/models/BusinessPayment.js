const mongoose = require('mongoose');

const businessPaymentSchema = new mongoose.Schema(
  {
    business: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true
    },
    invoice: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BusinessInvoice',
      required: true,
      index: true
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BusinessCustomer',
      default: null,
      index: true
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01
    },
    method: {
      type: String,
      enum: ['cash', 'upi', 'bank_transfer', 'card', 'cheque', 'other'],
      default: 'cash'
    },
    referenceNumber: {
      type: String,
      trim: true,
      default: ''
    },
    note: {
      type: String,
      trim: true,
      default: ''
    },
    paidAt: {
      type: Date,
      default: Date.now
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    }
  },
  { timestamps: true }
);

businessPaymentSchema.index({ business: 1, paidAt: -1 });

module.exports = mongoose.model('BusinessPayment', businessPaymentSchema);
