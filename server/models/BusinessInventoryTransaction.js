const mongoose = require('mongoose');

const businessInventoryTransactionSchema = new mongoose.Schema(
  {
    business: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true
    },
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BusinessProduct',
      required: true,
      index: true
    },
    type: {
      type: String,
      enum: ['stock_in', 'stock_out', 'sale', 'sale_return', 'adjustment'],
      required: true
    },
    quantityChange: {
      type: Number,
      required: true
    },
    previousStock: {
      type: Number,
      required: true
    },
    newStock: {
      type: Number,
      required: true
    },
    referenceType: {
      type: String,
      enum: ['manual', 'invoice', 'cancellation', 'initial'],
      default: 'manual'
    },
    referenceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null
    },
    note: {
      type: String,
      trim: true,
      default: ''
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    }
  },
  { timestamps: true }
);

businessInventoryTransactionSchema.index({ business: 1, createdAt: -1 });

module.exports = mongoose.model('BusinessInventoryTransaction', businessInventoryTransactionSchema);
