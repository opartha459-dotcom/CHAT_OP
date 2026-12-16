const mongoose = require('mongoose');

const businessProductSchema = new mongoose.Schema(
  {
    business: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160
    },
    imageUrl: {
      type: String,
      default: ''
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ''
    },
    sku: {
      type: String,
      trim: true,
      uppercase: true,
      default: ''
    },
    barcode: {
      type: String,
      trim: true,
      default: ''
    },
    category: {
      type: String,
      trim: true,
      default: 'General',
      index: true
    },
    hsnSac: {
      type: String,
      trim: true,
      default: ''
    },
    purchasePrice: {
      type: Number,
      default: 0,
      min: 0
    },
    sellingPrice: {
      type: Number,
      required: true,
      default: 0,
      min: 0
    },
    gstRate: {
      type: Number,
      default: 0,
      min: 0,
      max: 100
    },
    taxCategory: {
      type: String,
      enum: ['taxable', 'exempt', 'nil_rated', 'zero_rated', 'non_gst'],
      default: 'taxable'
    },
    unit: {
      type: String,
      trim: true,
      uppercase: true,
      default: 'PCS'
    },
    stock: {
      type: Number,
      default: 0
    },
    minStockLevel: {
      type: Number,
      default: 5,
      min: 0
    },
    trackInventory: {
      type: Boolean,
      default: true
    },
    isAvailable: {
      type: Boolean,
      default: true
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true
    },
    salesCount: {
      type: Number,
      default: 0
    },
    lastUsedAt: {
      type: Date,
      default: null
    },
    customAttributes: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    }
  },
  { timestamps: true }
);

businessProductSchema.index({ business: 1, name: 1 });
businessProductSchema.index({ business: 1, sku: 1 });
businessProductSchema.index({ business: 1, barcode: 1 });

module.exports = mongoose.model('BusinessProduct', businessProductSchema);
