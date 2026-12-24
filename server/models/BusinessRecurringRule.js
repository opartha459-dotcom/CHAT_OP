const mongoose = require('mongoose');

const recurringItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'BusinessProduct', default: null },
    name: { type: String, required: true, trim: true },
    hsnSac: { type: String, default: '', trim: true },
    quantity: { type: Number, required: true, min: 0.001, default: 1 },
    unit: { type: String, default: 'PCS', trim: true },
    unitPrice: { type: Number, required: true, min: 0 },
    gstRate: { type: Number, default: 0, min: 0, max: 100 }
  },
  { _id: false }
);

const businessRecurringRuleSchema = new mongoose.Schema(
  {
    business: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true
    },
    frequency: {
      type: String,
      enum: ['daily', 'weekly', 'monthly', 'quarterly', 'yearly', 'custom_days'],
      default: 'monthly'
    },
    intervalDays: {
      type: Number,
      default: 30,
      min: 1,
      max: 365
    },
    nextRunAt: {
      type: Date,
      required: true,
      index: true
    },
    lastRunAt: {
      type: Date,
      default: null
    },
    totalRuns: {
      type: Number,
      default: 0
    },
    actionMode: {
      type: String,
      enum: ['create_invoice', 'notify_only'],
      default: 'create_invoice'
    },
    targetInvoice: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BusinessInvoice',
      default: null
    },
    targetInvoiceDate: {
      type: String,
      default: ''
    },
    customerInvoices: [
      {
        customer: { type: mongoose.Schema.Types.ObjectId, ref: 'BusinessCustomer', required: true },
        invoice: { type: mongoose.Schema.Types.ObjectId, ref: 'BusinessInvoice', required: true },
        _id: false
      }
    ],
    customers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'BusinessCustomer'
      }
    ],
    items: {
      type: [recurringItemSchema],
      default: []
    },
    invoiceType: {
      type: String,
      enum: ['gst_tax_invoice', 'bill_of_supply', 'non_gst_invoice', 'proforma'],
      default: 'non_gst_invoice'
    },
    autoNotifyCustomer: {
      type: Boolean,
      default: true
    },
    notes: {
      type: String,
      default: '',
      trim: true
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    }
  },
  { timestamps: true }
);

businessRecurringRuleSchema.index({ isActive: 1, nextRunAt: 1 });

module.exports = mongoose.model('BusinessRecurringRule', businessRecurringRuleSchema);
