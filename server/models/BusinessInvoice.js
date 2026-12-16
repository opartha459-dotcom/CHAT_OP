const mongoose = require('mongoose');

const invoiceItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BusinessProduct',
      default: null
    },
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: '' },
    sku: { type: String, trim: true, default: '' },
    hsnSac: { type: String, trim: true, default: '' },
    unit: { type: String, trim: true, default: 'PCS' },
    quantity: { type: Number, required: true, min: 0 },
    unitPrice: { type: Number, required: true, min: 0 },
    discountType: { type: String, enum: ['amount', 'percent'], default: 'amount' },
    discountValue: { type: Number, default: 0, min: 0 },
    discountAmount: { type: Number, default: 0 },
    gstRate: { type: Number, default: 0, min: 0 },
    taxCategory: {
      type: String,
      enum: ['taxable', 'exempt', 'nil_rated', 'zero_rated', 'non_gst'],
      default: 'taxable'
    },
    taxableValue: { type: Number, default: 0 },
    cgstRate: { type: Number, default: 0 },
    cgstAmount: { type: Number, default: 0 },
    sgstRate: { type: Number, default: 0 },
    sgstAmount: { type: Number, default: 0 },
    igstRate: { type: Number, default: 0 },
    igstAmount: { type: Number, default: 0 },
    totalTax: { type: Number, default: 0 },
    lineTotal: { type: Number, default: 0 }
  },
  { _id: true }
);

const businessInvoiceSchema = new mongoose.Schema(
  {
    business: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true
    },
    invoiceNumber: {
      type: String,
      required: true,
      trim: true
    },
    invoiceType: {
      type: String,
      enum: [
        'gst_tax_invoice',
        'bill_of_supply',
        'non_gst_invoice',
        'quotation',
        'proforma',
        'credit_note',
        'debit_note'
      ],
      default: 'gst_tax_invoice'
    },
    template: {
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
    invoiceDate: {
      type: Date,
      default: Date.now,
      index: true
    },
    dueDate: {
      type: Date,
      default: null
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BusinessCustomer',
      default: null,
      index: true
    },
    // Immutable snapshots so old invoices never mutate when profiles/products change
    businessSnapshot: {
      name: { type: String, default: '' },
      legalName: { type: String, default: '' },
      logoUrl: { type: String, default: '' },
      phone: { type: String, default: '' },
      email: { type: String, default: '' },
      address: { type: String, default: '' },
      state: { type: String, default: '' },
      stateCode: { type: String, default: '' },
      pinCode: { type: String, default: '' },
      gstRegistered: { type: Boolean, default: false },
      gstin: { type: String, default: '' },
      gstRegistrationType: { type: String, default: 'unregistered' }
    },
    customerSnapshot: {
      name: { type: String, required: true, trim: true },
      mobile: { type: String, default: '' },
      email: { type: String, default: '' },
      billingAddress: { type: String, default: '' },
      state: { type: String, default: '' },
      stateCode: { type: String, default: '' },
      pinCode: { type: String, default: '' },
      gstin: { type: String, default: '' },
      customerType: { type: String, default: 'retail' }
    },
    placeOfSupply: {
      type: String,
      trim: true,
      default: ''
    },
    placeOfSupplyCode: {
      type: String,
      trim: true,
      default: ''
    },
    supplyType: {
      type: String,
      enum: ['intra_state', 'inter_state', 'exempt'],
      default: 'intra_state'
    },
    pricingMode: {
      type: String,
      enum: ['exclusive', 'inclusive'],
      default: 'exclusive'
    },
    reverseCharge: {
      type: Boolean,
      default: false
    },
    items: [invoiceItemSchema],
    subtotal: { type: Number, default: 0 },
    itemDiscountTotal: { type: Number, default: 0 },
    invoiceDiscountType: { type: String, enum: ['amount', 'percent'], default: 'amount' },
    invoiceDiscountValue: { type: Number, default: 0 },
    invoiceDiscountAmount: { type: Number, default: 0 },
    taxableAmount: { type: Number, default: 0 },
    cgstTotal: { type: Number, default: 0 },
    sgstTotal: { type: Number, default: 0 },
    igstTotal: { type: Number, default: 0 },
    taxTotal: { type: Number, default: 0 },
    additionalCharges: { type: Number, default: 0 },
    roundOff: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0 },
    amountPaid: { type: Number, default: 0 },
    balanceDue: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['draft', 'issued', 'paid', 'partially_paid', 'unpaid', 'cancelled'],
      default: 'issued',
      index: true
    },
    notes: { type: String, default: '' },
    termsAndConditions: { type: String, default: '' },
    paymentInstructions: { type: String, default: '' },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    cancelReason: { type: String, default: '' },
    inventoryDeducted: { type: Boolean, default: false },
    chatDeliveryStatus: {
      type: String,
      enum: ['not_linked', 'pending', 'sent', 'failed'],
      default: 'not_linked'
    },
    chatDeliveryError: { type: String, default: '' },
    chatConversationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', default: null },
    idempotencyKey: { type: String, default: null, index: true },
    customAttributes: { type: mongoose.Schema.Types.Mixed, default: {} }
  },
  { timestamps: true }
);

businessInvoiceSchema.index({ business: 1, invoiceNumber: 1 }, { unique: true });
businessInvoiceSchema.index({ business: 1, status: 1, invoiceDate: -1 });
businessInvoiceSchema.index({ business: 1, idempotencyKey: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('BusinessInvoice', businessInvoiceSchema);
