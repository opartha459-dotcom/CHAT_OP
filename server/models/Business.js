const mongoose = require('mongoose');

const businessSchema = new mongoose.Schema(
  {
    businessCode: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },
    legalName: {
      type: String,
      trim: true,
      maxlength: 150,
      default: ''
    },
    logoUrl: {
      type: String,
      default: ''
    },
    description: {
      type: String,
      trim: true,
      maxlength: 600,
      default: ''
    },
    category: {
      type: String,
      trim: true,
      default: 'Retail Shop',
      index: true
    },
    phone: {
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
    address: {
      type: String,
      trim: true,
      default: ''
    },
    city: {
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
    website: {
      type: String,
      trim: true,
      default: ''
    },
    gstRegistered: {
      type: Boolean,
      default: false
    },
    gstin: {
      type: String,
      trim: true,
      uppercase: true,
      default: ''
    },
    gstRegistrationType: {
      type: String,
      enum: ['regular', 'composition', 'unregistered'],
      default: 'unregistered'
    },
    joinMode: {
      type: String,
      enum: ['invite_only', 'link', 'approval', 'direct'],
      default: 'invite_only'
    },
    inviteCode: {
      type: String,
      unique: true,
      sparse: true
    },
    status: {
      type: String,
      enum: ['pending_approval', 'active', 'suspended', 'banned', 'rejected', 'deleted'],
      default: 'active',
      index: true
    },
    statusReason: {
      type: String,
      default: ''
    },
    deletedAt: {
      type: Date,
      default: null,
      index: true
    },
    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    customUnits: {
      type: [String],
      default: []
    },
    customFields: [
      {
        key: { type: String, required: true, trim: true },
        label: { type: String, required: true, trim: true },
        fieldType: { type: String, enum: ['text', 'number', 'dropdown', 'date', 'checkbox'], default: 'text' },
        options: { type: [String], default: [] },
        required: { type: Boolean, default: false }
      }
    ],
    invoiceSettings: {
      prefix: { type: String, trim: true, uppercase: true, default: 'INV' },
      nextSequence: { type: Number, default: 1, min: 1 },
      defaultTemplate: {
        type: String,
        enum: [
          'corporate',
          'retail',
          'wholesale',
          'service',
          'gst_tax',
          'bill_of_supply',
          'quotation',
          'proforma'
        ],
        default: 'gst_tax'
      },
      accentColor: { type: String, default: '#4f46e5' },
      footerText: { type: String, default: 'Thank you for your business!' },
      termsAndConditions: { type: String, default: 'Goods once sold will not be taken back without prior approval.' },
      paymentInstructions: { type: String, default: '' },
      signatureUrl: { type: String, default: '' },
      stampUrl: { type: String, default: '' },
      upiQrUrl: { type: String, default: '' },
      upiQrHistory: { type: [String], default: [] },
      upiQrTransform: {
        scale: { type: Number, default: 1 },
        rotation: { type: Number, default: 0 },
        offsetX: { type: Number, default: 0 },
        offsetY: { type: Number, default: 0 }
      },
      upiId: { type: String, default: '' },
      customUnits: { type: [String], default: [] },
      customCategories: { type: [String], default: [] }
    }
  },
  { timestamps: true }
);

businessSchema.index({ owner: 1, status: 1 });

module.exports = mongoose.model('Business', businessSchema);
