const mongoose = require('mongoose');
const Business = require('../models/Business');
const BusinessCustomer = require('../models/BusinessCustomer');
const BusinessProduct = require('../models/BusinessProduct');
const BusinessInventoryTransaction = require('../models/BusinessInventoryTransaction');
const BusinessInvoice = require('../models/BusinessInvoice');
const BusinessPayment = require('../models/BusinessPayment');
const BusinessAnnouncement = require('../models/BusinessAnnouncement');
const BusinessMember = require('../models/BusinessMember');
const BusinessStory = require('../models/BusinessStory');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const { calculateInvoiceTotals, round2 } = require('../utils/gstCalculator');
const { buildCsv, buildExcelWorkbook } = require('../utils/businessExport');
const { generateUniqueInvoiceNumber } = require('../utils/invoiceNumberHelper');
const { logBusinessAction } = require('./businessController');

// GET /api/business/:businessId/billing/suggestions
const getBillingSuggestions = async (req, res) => {
  try {
    const businessId = req.business._id;
    const { q = '', customerId = '' } = req.query;

    const filter = { business: businessId, isArchived: false, isAvailable: true };
    if (q.trim()) {
      const rx = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: rx }, { sku: rx }, { barcode: rx }, { category: rx }];
    }

    const [matches, recentProducts, topProducts, recentCustomers] = await Promise.all([
      BusinessProduct.find(filter).sort({ salesCount: -1, lastUsedAt: -1 }).limit(15).lean(),
      BusinessProduct.find({ business: businessId, isArchived: false, isAvailable: true, lastUsedAt: { $ne: null } })
        .sort({ lastUsedAt: -1 })
        .limit(6)
        .lean(),
      BusinessProduct.find({ business: businessId, isArchived: false, isAvailable: true })
        .sort({ salesCount: -1 })
        .limit(6)
        .lean(),
      BusinessCustomer.find({ business: businessId, membershipStatus: 'active' })
        .sort({ lastBilledAt: -1, totalPurchases: -1 })
        .limit(6)
        .lean()
    ]);

    let customerRecommended = [];
    if (customerId && mongoose.Types.ObjectId.isValid(customerId)) {
      const pastInvoices = await BusinessInvoice.find({
        business: businessId,
        customer: customerId,
        status: { $ne: 'cancelled' }
      })
        .select('items.product')
        .sort({ invoiceDate: -1 })
        .limit(10)
        .lean();

      const prodIds = [];
      for (const inv of pastInvoices) {
        for (const it of inv.items || []) {
          if (it.product) prodIds.push(it.product);
        }
      }
      if (prodIds.length > 0) {
        customerRecommended = await BusinessProduct.find({
          _id: { $in: prodIds },
          business: businessId,
          isArchived: false,
          isAvailable: true
        })
          .limit(6)
          .lean();
      }
    }

    return res.json({
      success: true,
      matches,
      recentProducts,
      topProducts,
      customerRecommended,
      recentCustomers
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load billing suggestions.' });
  }
};

// POST /api/business/:businessId/billing/preview
const previewInvoiceCalculation = async (req, res) => {
  try {
    const business = req.business;
    const {
      customerId,
      customerOverride,
      items = [],
      invoiceType = 'gst_tax_invoice',
      pricingMode = 'exclusive',
      placeOfSupply = '',
      invoiceDiscountType = 'amount',
      invoiceDiscountValue = 0,
      additionalCharges = 0,
      enableRoundOff = true
    } = req.body;

    let customer = customerOverride || null;
    if (!customer && customerId && mongoose.Types.ObjectId.isValid(customerId)) {
      customer = await BusinessCustomer.findOne({ _id: customerId, business: business._id }).lean();
    }

    const totals = calculateInvoiceTotals({
      business,
      customer,
      items,
      invoiceType,
      pricingMode,
      placeOfSupply,
      invoiceDiscountType,
      invoiceDiscountValue,
      additionalCharges,
      enableRoundOff
    });

    return res.json({ success: true, calculation: totals });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to calculate invoice totals.' });
  }
};

// POST /api/business/:businessId/invoices
const createInvoice = async (req, res) => {
  try {
    const business = req.business;
    const {
      customerId,
      customerSnapshot: bodyCustSnapshot,
      items = [],
      invoiceType = 'gst_tax_invoice',
      template,
      invoiceDate,
      dueDate,
      pricingMode = 'exclusive',
      placeOfSupply = '',
      reverseCharge = false,
      invoiceDiscountType = 'amount',
      invoiceDiscountValue = 0,
      additionalCharges = 0,
      enableRoundOff = true,
      amountPaid = 0,
      paymentMethod = 'cash',
      paymentReference = '',
      status: requestedStatus,
      notes = '',
      termsAndConditions,
      paymentInstructions
    } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'At least one invoice item is required.' });
    }

    let customerDoc = null;
    if (customerId && mongoose.Types.ObjectId.isValid(customerId)) {
      customerDoc = await BusinessCustomer.findOne({ _id: customerId, business: business._id });
      if (!customerDoc) {
        return res.status(404).json({ success: false, message: 'Selected customer does not belong to this business.' });
      }
    }

    const custSnap = {
      name: (bodyCustSnapshot?.name || customerDoc?.name || 'Walk-in Customer').trim(),
      mobile: (bodyCustSnapshot?.mobile ?? customerDoc?.mobile ?? '').trim(),
      email: (bodyCustSnapshot?.email ?? customerDoc?.email ?? '').trim(),
      billingAddress: (bodyCustSnapshot?.billingAddress ?? customerDoc?.billingAddress ?? '').trim(),
      state: (bodyCustSnapshot?.state ?? customerDoc?.state ?? '').trim(),
      stateCode: (bodyCustSnapshot?.stateCode ?? customerDoc?.stateCode ?? '').trim(),
      pinCode: (bodyCustSnapshot?.pinCode ?? customerDoc?.pinCode ?? '').trim(),
      gstin: (bodyCustSnapshot?.gstin ?? customerDoc?.gstin ?? '').trim().toUpperCase(),
      customerType: bodyCustSnapshot?.customerType || customerDoc?.customerType || 'retail'
    };

    const isDraft = requestedStatus === 'draft';
    const isNonStockDoc = ['quotation', 'proforma', 'credit_note', 'debit_note'].includes(invoiceType);
    const shouldDeductStock = !isDraft && !isNonStockDoc;

    // Validate stock availability before generating sequence number
    const productIds = items.map((i) => i.product).filter((id) => id && mongoose.Types.ObjectId.isValid(id));
    const productDocs = productIds.length
      ? await BusinessProduct.find({ _id: { $in: productIds }, business: business._id })
      : [];
    const prodMap = new Map(productDocs.map((p) => [p._id.toString(), p]));

    if (shouldDeductStock) {
      for (const item of items) {
        if (!item.product) continue;
        const p = prodMap.get(item.product.toString());
        if (!p) {
          return res.status(404).json({ success: false, message: `Product "${item.name}" not found in this business.` });
        }
        const qty = Math.max(0, Number(item.quantity) || 0);
        if (p.trackInventory && p.stock < qty) {
          return res.status(400).json({
            success: false,
            message: `Insufficient stock for "${p.name}". Available: ${p.stock} ${p.unit}, Requested: ${qty}`
          });
        }
      }
    }

    const calc = calculateInvoiceTotals({
      business,
      customer: custSnap,
      items,
      invoiceType,
      pricingMode,
      placeOfSupply,
      invoiceDiscountType,
      invoiceDiscountValue,
      additionalCharges,
      enableRoundOff
    });

    // Real-life unique invoice number per business
    const { invoiceNumber } = await generateUniqueInvoiceNumber(
      business._id,
      business.invoiceSettings?.prefix || 'INV'
    );

    const paidNum = isDraft ? 0 : Math.min(calc.grandTotal, Math.max(0, round2(amountPaid)));
    const balanceDue = round2(Math.max(0, calc.grandTotal - paidNum));

    let finalStatus = isDraft ? 'draft' : 'unpaid';
    if (!isDraft) {
      if (paidNum >= calc.grandTotal && calc.grandTotal > 0) finalStatus = 'paid';
      else if (paidNum > 0) finalStatus = 'partially_paid';
      else if (['quotation', 'proforma'].includes(invoiceType)) finalStatus = 'issued';
      else finalStatus = 'unpaid';
    }

    const invoice = await BusinessInvoice.create({
      business: business._id,
      invoiceNumber,
      invoiceType,
      template: template || business.invoiceSettings?.defaultTemplate || 'gst_tax',
      invoiceDate: invoiceDate ? new Date(invoiceDate) : new Date(),
      dueDate: dueDate ? new Date(dueDate) : null,
      customer: customerDoc?._id || null,
      businessSnapshot: {
        name: business.name,
        legalName: business.legalName || business.name,
        logoUrl: business.logoUrl || '',
        phone: business.phone || '',
        email: business.email || '',
        address: business.address || '',
        state: business.state || '',
        stateCode: business.stateCode || '',
        pinCode: business.pinCode || '',
        gstRegistered: Boolean(business.gstRegistered),
        gstin: business.gstin || '',
        gstRegistrationType: business.gstRegistrationType || 'unregistered'
      },
      customerSnapshot: custSnap,
      placeOfSupply: placeOfSupply || custSnap.state || business.state || '',
      placeOfSupplyCode: calc.placeOfSupplyCode,
      supplyType: calc.supplyType,
      pricingMode,
      reverseCharge: Boolean(reverseCharge),
      items: calc.items,
      subtotal: calc.subtotal,
      itemDiscountTotal: calc.itemDiscountTotal,
      invoiceDiscountType,
      invoiceDiscountValue: round2(invoiceDiscountValue),
      invoiceDiscountAmount: calc.invoiceDiscountAmount,
      taxableAmount: calc.taxableAmount,
      cgstTotal: calc.cgstTotal,
      sgstTotal: calc.sgstTotal,
      igstTotal: calc.igstTotal,
      taxTotal: calc.taxTotal,
      additionalCharges: calc.additionalCharges,
      roundOff: calc.roundOff,
      grandTotal: calc.grandTotal,
      amountPaid: paidNum,
      balanceDue,
      status: finalStatus,
      notes: (notes || '').trim(),
      termsAndConditions: termsAndConditions ?? business.invoiceSettings?.termsAndConditions ?? '',
      paymentInstructions: paymentInstructions ?? business.invoiceSettings?.paymentInstructions ?? '',
      createdBy: req.user._id,
      inventoryDeducted: shouldDeductStock
    });

    // Deduct stock & update product usage stats
    if (shouldDeductStock) {
      const now = new Date();
      for (const item of calc.items) {
        if (!item.product) continue;
        const p = prodMap.get(item.product.toString());
        if (!p) continue;
        p.salesCount = (p.salesCount || 0) + 1;
        p.lastUsedAt = now;
        if (p.trackInventory) {
          const prevStock = p.stock || 0;
          const nextStock = Math.max(0, prevStock - item.quantity);
          p.stock = nextStock;
          await BusinessInventoryTransaction.create({
            business: business._id,
            product: p._id,
            type: 'sale',
            quantityChange: -item.quantity,
            previousStock: prevStock,
            newStock: nextStock,
            referenceType: 'invoice',
            referenceId: invoice._id,
            note: `Sold via ${invoiceNumber}`,
            performedBy: req.user._id
          });
        }
        await p.save();
      }
    }

    // Record initial payment & update customer totals
    if (paidNum > 0) {
      await BusinessPayment.create({
        business: business._id,
        invoice: invoice._id,
        customer: customerDoc?._id || null,
        amount: paidNum,
        method: paymentMethod || 'cash',
        referenceNumber: paymentReference || '',
        note: `Initial payment for ${invoiceNumber}`,
        recordedBy: req.user._id
      });
    }

    if (customerDoc && !isDraft && !isNonStockDoc) {
      customerDoc.totalPurchases = round2((customerDoc.totalPurchases || 0) + calc.grandTotal);
      customerDoc.totalPaid = round2((customerDoc.totalPaid || 0) + paidNum);
      customerDoc.outstandingBalance = round2((customerDoc.outstandingBalance || 0) + balanceDue);
      customerDoc.lastBilledAt = new Date();
      await customerDoc.save();

      if (customerDoc.linkedUser) {
        const io = req.app?.get('io');
        if (io) {
          io.to(`user:${customerDoc.linkedUser.toString()}`).emit('business:customer_updated', {
            businessId: business._id,
            invoiceId: invoice._id
          });
        }
        Notification.create({
          recipient: customerDoc.linkedUser,
          sender: req.user._id,
          type: 'system',
          title: `New Invoice ${invoiceNumber} from ${business.name}`,
          content: `Amount: ₹${calc.grandTotal.toFixed(2)} (${finalStatus.replace('_', ' ')})`,
          link: `/chat?businessId=${business._id}&invoiceId=${invoice._id}`
        }).catch(() => {});
      }
    }

    await logBusinessAction(
      business._id,
      req.user._id,
      'create_invoice',
      'invoice',
      invoice._id,
      `Generated ${invoiceNumber} for ${custSnap.name} (₹${calc.grandTotal})`
    );

    return res.status(201).json({ success: true, invoice });
  } catch (err) {
    console.error('[business] createInvoice:', err);
    return res.status(500).json({ success: false, message: 'Failed to create invoice.' });
  }
};

// GET /api/business/:businessId/invoices
const getInvoices = async (req, res) => {
  try {
    const { search = '', status = 'all', type = 'all', from = '', to = '', customerId = '' } = req.query;
    const filter = { business: req.business._id };
    if (status !== 'all') filter.status = status;
    if (type !== 'all') filter.invoiceType = type;
    if (customerId && mongoose.Types.ObjectId.isValid(customerId)) filter.customer = customerId;
    if (from || to) {
      filter.invoiceDate = {};
      if (from) filter.invoiceDate.$gte = new Date(from);
      if (to) {
        const end = new Date(to);
        end.setHours(23, 59, 59, 999);
        filter.invoiceDate.$lte = end;
      }
    }
    if (search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ invoiceNumber: rx }, { 'customerSnapshot.name': rx }, { 'customerSnapshot.mobile': rx }];
    }

    const invoices = await BusinessInvoice.find(filter)
      .sort({ invoiceDate: -1, createdAt: -1 })
      .limit(200)
      .lean();
    return res.json({ success: true, invoices });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load invoices.' });
  }
};

// POST /api/business/:businessId/invoices/:invoiceId/payments
const recordInvoicePayment = async (req, res) => {
  try {
    const { amount, method = 'cash', referenceNumber = '', note = '' } = req.body;
    const payAmount = round2(amount);
    if (!payAmount || payAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Payment amount must be greater than 0.' });
    }

    const invoice = await BusinessInvoice.findOne({ _id: req.params.invoiceId, business: req.business._id });
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found.' });
    if (invoice.status === 'cancelled') {
      return res.status(400).json({ success: false, message: 'Cannot record payment on a cancelled invoice.' });
    }

    const applied = Math.min(invoice.balanceDue, payAmount);
    invoice.amountPaid = round2((invoice.amountPaid || 0) + applied);
    invoice.balanceDue = round2(Math.max(0, invoice.grandTotal - invoice.amountPaid));
    invoice.status = invoice.balanceDue <= 0 ? 'paid' : 'partially_paid';
    await invoice.save();

    const payment = await BusinessPayment.create({
      business: req.business._id,
      invoice: invoice._id,
      customer: invoice.customer || null,
      amount: applied,
      method,
      referenceNumber,
      note,
      recordedBy: req.user._id
    });

    if (invoice.customer) {
      const cust = await BusinessCustomer.findById(invoice.customer);
      if (cust) {
        cust.totalPaid = round2((cust.totalPaid || 0) + applied);
        cust.outstandingBalance = round2(Math.max(0, (cust.outstandingBalance || 0) - applied));
        await cust.save();

        if (cust.linkedUser) {
          const io = req.app?.get('io');
          if (io) {
            io.to(`user:${cust.linkedUser.toString()}`).emit('business:customer_updated', {
              businessId: req.business._id,
              invoiceId: invoice._id
            });
          }
        }
      }
    }

    await logBusinessAction(
      req.business._id,
      req.user._id,
      'record_payment',
      'invoice',
      invoice._id,
      `Recorded ₹${applied} payment on ${invoice.invoiceNumber}`
    );

    return res.json({ success: true, invoice, payment });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to record payment.' });
  }
};

// POST /api/business/:businessId/invoices/:invoiceId/revoke-payment
const revokeInvoicePayment = async (req, res) => {
  try {
    const { mode = 'last', paymentId = null, reason = 'Payment revoked by staff/owner' } = req.body || {};
    const invoice = await BusinessInvoice.findOne({ _id: req.params.invoiceId, business: req.business._id });
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found.' });
    if (invoice.status === 'cancelled') {
      return res.status(400).json({ success: false, message: 'Cannot revoke payment on a cancelled invoice.' });
    }
    if ((invoice.amountPaid || 0) <= 0) {
      return res.status(400).json({ success: false, message: 'This invoice has no recorded payment to revoke.' });
    }

    let revokedAmount = 0;
    if (paymentId && mongoose.Types.ObjectId.isValid(paymentId)) {
      const targetPay = await BusinessPayment.findOne({ _id: paymentId, invoice: invoice._id, business: req.business._id });
      if (!targetPay) return res.status(404).json({ success: false, message: 'Payment record not found.' });
      revokedAmount = round2(targetPay.amount || 0);
      await targetPay.deleteOne();
    } else if (mode === 'all') {
      const allPays = await BusinessPayment.find({ invoice: invoice._id, business: req.business._id }).lean();
      const sumFromRecords = round2(allPays.reduce((s, p) => s + (Number(p.amount) || 0), 0));
      revokedAmount = sumFromRecords > 0 ? Math.min(invoice.amountPaid, sumFromRecords) : round2(invoice.amountPaid);
      await BusinessPayment.deleteMany({ invoice: invoice._id, business: req.business._id });
    } else {
      const lastPay = await BusinessPayment.findOne({ invoice: invoice._id, business: req.business._id }).sort({ paidAt: -1, createdAt: -1 });
      if (lastPay) {
        revokedAmount = round2(lastPay.amount || 0);
        await lastPay.deleteOne();
      } else {
        revokedAmount = round2(invoice.amountPaid);
      }
    }

    revokedAmount = Math.min(round2(invoice.amountPaid), Math.max(0, revokedAmount));
    invoice.amountPaid = round2(Math.max(0, (invoice.amountPaid || 0) - revokedAmount));
    invoice.balanceDue = round2(Math.max(0, invoice.grandTotal - invoice.amountPaid));
    if (invoice.amountPaid <= 0) {
      invoice.status = ['quotation', 'proforma'].includes(invoice.invoiceType) ? 'issued' : 'unpaid';
    } else if (invoice.balanceDue > 0) {
      invoice.status = 'partially_paid';
    }
    await invoice.save();

    if (invoice.customer && revokedAmount > 0) {
      const cust = await BusinessCustomer.findById(invoice.customer);
      if (cust) {
        cust.totalPaid = round2(Math.max(0, (cust.totalPaid || 0) - revokedAmount));
        cust.outstandingBalance = round2((cust.outstandingBalance || 0) + revokedAmount);
        await cust.save();

        if (cust.linkedUser) {
          const io = req.app?.get('io');
          if (io) {
            io.to(`user:${cust.linkedUser.toString()}`).emit('business:customer_updated', {
              businessId: req.business._id,
              invoiceId: invoice._id
            });
          }
        }
      }
    }

    await logBusinessAction(
      req.business._id,
      req.user._id,
      'revoke_payment',
      'invoice',
      invoice._id,
      `Revoked ₹${revokedAmount} payment on ${invoice.invoiceNumber}: ${String(reason || '').trim()}`
    );

    return res.json({ success: true, invoice, revokedAmount });
  } catch (err) {
    console.error('[business] revokeInvoicePayment:', err);
    return res.status(500).json({ success: false, message: 'Failed to revoke payment.' });
  }
};

// POST /api/business/:businessId/invoices/:invoiceId/cancel
const cancelInvoice = async (req, res) => {
  try {
    const invoice = await BusinessInvoice.findOne({ _id: req.params.invoiceId, business: req.business._id });
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found.' });
    if (invoice.status === 'cancelled') {
      return res.status(400).json({ success: false, message: 'Invoice is already cancelled.' });
    }

    invoice.status = 'cancelled';
    invoice.cancelledBy = req.user._id;
    invoice.cancelReason = (req.body.reason || 'Cancelled by business').trim();
    await invoice.save();

    // Restore stock if previously deducted
    if (invoice.inventoryDeducted) {
      for (const item of invoice.items || []) {
        if (!item.product) continue;
        const p = await BusinessProduct.findOne({ _id: item.product, business: req.business._id });
        if (p && p.trackInventory) {
          const prevStock = p.stock || 0;
          const nextStock = prevStock + item.quantity;
          p.stock = nextStock;
          await p.save();
          await BusinessInventoryTransaction.create({
            business: req.business._id,
            product: p._id,
            type: 'sale_return',
            quantityChange: item.quantity,
            previousStock: prevStock,
            newStock: nextStock,
            referenceType: 'cancellation',
            referenceId: invoice._id,
            note: `Restored from cancelled ${invoice.invoiceNumber}`,
            performedBy: req.user._id
          });
        }
      }
    }

    if (invoice.customer && invoice.balanceDue > 0) {
      const cust = await BusinessCustomer.findById(invoice.customer);
      if (cust) {
        cust.outstandingBalance = round2(Math.max(0, (cust.outstandingBalance || 0) - invoice.balanceDue));
        await cust.save();
      }
    }

    await logBusinessAction(
      req.business._id,
      req.user._id,
      'cancel_invoice',
      'invoice',
      invoice._id,
      `Cancelled ${invoice.invoiceNumber}: ${invoice.cancelReason}`
    );

    return res.json({ success: true, invoice });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to cancel invoice.' });
  }
};

// ───────────── BUSINESS ANNOUNCEMENTS ─────────────

const getAnnouncements = async (req, res) => {
  try {
    const announcements = await BusinessAnnouncement.find({ business: req.business._id })
      .sort({ isPinned: -1, createdAt: -1 })
      .populate('createdBy', 'username nickname')
      .lean();
    return res.json({ success: true, announcements });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load announcements.' });
  }
};

const createAnnouncement = async (req, res) => {
  try {
    const { title, content, imageUrl, category, isPinned, notifyCustomers } = req.body;
    if (!title?.trim() || !content?.trim()) {
      return res.status(400).json({ success: false, message: 'Title and content are required.' });
    }
    const announcement = await BusinessAnnouncement.create({
      business: req.business._id,
      title: title.trim(),
      content: content.trim(),
      imageUrl: imageUrl || '',
      category: category || 'notice',
      isPinned: Boolean(isPinned),
      notifyCustomers: Boolean(notifyCustomers),
      createdBy: req.user._id
    });

    if (notifyCustomers) {
      const customers = await BusinessCustomer.find({
        business: req.business._id,
        membershipStatus: 'active',
        linkedUser: { $ne: null }
      })
        .select('linkedUser')
        .lean();
      const io = req.app?.get('io');
      for (const c of customers) {
        Notification.create({
          recipient: c.linkedUser,
          sender: req.user._id,
          type: 'system',
          title: `${req.business.name}: ${announcement.title}`,
          content: announcement.content.slice(0, 140)
        }).catch(() => {});
        if (io) {
          io.to(`user:${c.linkedUser.toString()}`).emit('business:announcement', {
            businessId: req.business._id,
            announcement
          });
        }
      }
    }

    return res.status(201).json({ success: true, announcement });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to create announcement.' });
  }
};

const updateAnnouncement = async (req, res) => {
  try {
    const ann = await BusinessAnnouncement.findOne({ _id: req.params.announcementId, business: req.business._id });
    if (!ann) return res.status(404).json({ success: false, message: 'Announcement not found.' });
    ['title', 'content', 'imageUrl', 'category', 'isPinned'].forEach((f) => {
      if (req.body[f] !== undefined) ann[f] = req.body[f];
    });
    await ann.save();
    return res.json({ success: true, announcement: ann });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to update announcement.' });
  }
};

const deleteAnnouncement = async (req, res) => {
  try {
    await BusinessAnnouncement.deleteOne({ _id: req.params.announcementId, business: req.business._id });
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to delete announcement.' });
  }
};

// ───────────── BUSINESS STORIES ─────────────

const getStories = async (req, res) => {
  try {
    const stories = await BusinessStory.find({
      business: req.business._id,
      isDeleted: { $ne: true },
      expiresAt: { $gt: new Date() }
    })
      .sort({ createdAt: -1 })
      .populate('createdBy', 'username nickname')
      .lean();
    return res.json({ success: true, stories });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load business stories.' });
  }
};

const createStory = async (req, res) => {
  try {
    const {
      mediaType = 'text',
      mediaUrl = '',
      backgroundImageUrl = '',
      spriteGrid = null,
      mediaTransform = null,
      storyLayout = null,
      audio = null,
      hasPoll = false,
      poll = null,
      text = '',
      richText = '',
      style = null,
      backgroundColor = '#1e1b4b',
      offerBadge = '',
      visibility = 'customers',
      hours = 24
    } = req.body;
    const hasExtraText = Array.isArray(storyLayout?.textLayers) && storyLayout.textLayers.some((l) => l?.text && l.text.trim());
    if (!text.trim() && !mediaUrl.trim() && !backgroundImageUrl.trim() && !audio?.url && !hasPoll && !hasExtraText) {
      return res.status(400).json({ success: false, message: 'Story text or media is required.' });
    }
    const allowedMediaType = ['text', 'image', 'video', 'image-grid'].includes(mediaType) ? mediaType : 'text';
    const expiresAt = new Date(Date.now() + Math.min(168, Math.max(1, Number(hours) || 24)) * 3600 * 1000);
    const story = await BusinessStory.create({
      business: req.business._id,
      mediaType: mediaUrl ? allowedMediaType : 'text',
      mediaUrl: String(mediaUrl || '').trim(),
      backgroundImageUrl: String(backgroundImageUrl || '').trim(),
      spriteGrid: spriteGrid && typeof spriteGrid === 'object' ? spriteGrid : null,
      mediaTransform: mediaTransform && typeof mediaTransform === 'object' ? mediaTransform : null,
      storyLayout: storyLayout && typeof storyLayout === 'object' ? storyLayout : null,
      audio: audio && typeof audio === 'object' ? audio : null,
      hasPoll: Boolean(hasPoll),
      poll: hasPoll && poll && typeof poll === 'object' ? poll : null,
      text: text.trim().slice(0, 600),
      richText: String(richText || ''),
      style: style || null,
      backgroundColor,
      offerBadge: offerBadge.trim(),
      visibility,
      expiresAt,
      createdBy: req.user._id
    });
    const io = req.app.get('io');
    if (io) {
      io.emit('business:story_created', {
        storyId: String(story._id),
        businessId: String(req.business._id)
      });
    }
    return res.status(201).json({ success: true, story });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to publish business story.' });
  }
};

const viewStory = async (req, res) => {
  try {
    const story = await BusinessStory.findOne({ _id: req.params.storyId, business: req.business._id });
    if (!story) return res.status(404).json({ success: false, message: 'Story not found.' });
    if (!story.views.some((v) => v.user?.toString() === req.user._id.toString())) {
      story.views.push({ user: req.user._id, viewedAt: new Date() });
      await story.save();
    }
    return res.json({ success: true, viewCount: story.views.length });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to record story view.' });
  }
};

const getStoryHistory = async (req, res) => {
  try {
    const stories = await BusinessStory.find({
      business: req.business._id
    })
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('createdBy', 'username nickname')
      .lean();
    return res.json({ success: true, stories });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load business story history.' });
  }
};

const deleteStory = async (req, res) => {
  try {
    const storyId = req.params.storyId;
    // Soft-delete: remove from live feed, keep in DB & Business Story History until Admin permanently deletes it
    await BusinessStory.updateOne(
      { _id: storyId, business: req.business._id },
      { $set: { isDeleted: true, deletedAt: new Date(), deletedBy: req.user._id } }
    );
    const io = req.app.get('io');
    if (io) {
      io.emit('business:story_deleted', {
        storyId: String(storyId),
        businessId: String(req.business._id),
        softDeleted: true
      });
    }
    return res.json({ success: true, softDeleted: true });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to delete story.' });
  }
};

// ───────────── REPORTS & EXPORTS (CSV / EXCEL) ─────────────

const exportBusinessReport = async (req, res) => {
  try {
    const { dataset = 'invoices', format = 'csv', from = '', to = '' } = req.query;
    const businessId = req.business._id;
    const dateFilter = {};
    if (from) dateFilter.$gte = new Date(from);
    if (to) {
      const end = new Date(to);
      end.setHours(23, 59, 59, 999);
      dateFilter.$lte = end;
    }

    let headers = [];
    let rows = [];
    let currencyCols = [];

    if (dataset === 'customers') {
      headers = ['Name', 'Mobile', 'Email', 'Type', 'GSTIN', 'State', 'Total Purchases', 'Total Paid', 'Outstanding Balance'];
      const list = await BusinessCustomer.find({ business: businessId, membershipStatus: { $ne: 'removed' } }).lean();
      rows = list.map((c) => [
        c.name, c.mobile, c.email, c.customerType, c.gstin, c.state,
        c.totalPurchases || 0, c.totalPaid || 0, c.outstandingBalance || 0
      ]);
      currencyCols = [6, 7, 8];
    } else if (dataset === 'products') {
      headers = ['Name', 'SKU', 'Category', 'HSN/SAC', 'Unit', 'Purchase Price', 'Selling Price', 'GST %', 'Stock', 'Min Stock'];
      const list = await BusinessProduct.find({ business: businessId, isArchived: false }).lean();
      rows = list.map((p) => [
        p.name, p.sku, p.category, p.hsnSac, p.unit,
        p.purchasePrice || 0, p.sellingPrice || 0, p.gstRate || 0, p.stock || 0, p.minStockLevel || 0
      ]);
      currencyCols = [5, 6];
    } else if (dataset === 'gst_summary') {
      headers = ['Invoice No', 'Date', 'Customer', 'Customer GSTIN', 'Supply Type', 'Taxable Value', 'CGST', 'SGST', 'IGST', 'Total Tax', 'Grand Total'];
      const q = { business: businessId, status: { $ne: 'cancelled' } };
      if (from || to) q.invoiceDate = dateFilter;
      const list = await BusinessInvoice.find(q).sort({ invoiceDate: -1 }).lean();
      rows = list.map((i) => [
        i.invoiceNumber,
        new Date(i.invoiceDate).toISOString().slice(0, 10),
        i.customerSnapshot?.name || '',
        i.customerSnapshot?.gstin || '',
        i.supplyType,
        i.taxableAmount || 0,
        i.cgstTotal || 0,
        i.sgstTotal || 0,
        i.igstTotal || 0,
        i.taxTotal || 0,
        i.grandTotal || 0
      ]);
      currencyCols = [5, 6, 7, 8, 9, 10];
    } else {
      headers = ['Invoice No', 'Type', 'Date', 'Customer', 'Status', 'Taxable', 'Tax', 'Grand Total', 'Paid', 'Balance Due'];
      const q = { business: businessId };
      if (from || to) q.invoiceDate = dateFilter;
      const list = await BusinessInvoice.find(q).sort({ invoiceDate: -1 }).lean();
      rows = list.map((i) => [
        i.invoiceNumber,
        i.invoiceType,
        new Date(i.invoiceDate).toISOString().slice(0, 10),
        i.customerSnapshot?.name || '',
        i.status,
        i.taxableAmount || 0,
        i.taxTotal || 0,
        i.grandTotal || 0,
        i.amountPaid || 0,
        i.balanceDue || 0
      ]);
      currencyCols = [5, 6, 7, 8, 9];
    }

    const safeBiz = req.business.name.replace(/[^a-z0-9]/gi, '_').slice(0, 24);
    if (format === 'excel' || format === 'xls' || format === 'xlsx') {
      const xml = buildExcelWorkbook([{ name: dataset.toUpperCase(), headers, rows, currencyCols }]);
      res.setHeader('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeBiz}_${dataset}.xls"`);
      return res.send(xml);
    }

    const csv = buildCsv(headers, rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeBiz}_${dataset}.csv"`);
    return res.send(csv);
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to export report.' });
  }
};

// GET /api/business/:businessId/my-account (Customer Dashboard & Invoices)
const getCustomerPortalSummary = async (req, res) => {
  try {
    const businessId = req.business._id;
    const customer = await BusinessCustomer.findOne({
      business: businessId,
      linkedUser: req.user._id,
      membershipStatus: 'active'
    }).lean();

    if (!customer) {
      return res.json({
        success: true,
        customer: null,
        invoices: [],
        payments: []
      });
    }

    const [invoices, payments] = await Promise.all([
      BusinessInvoice.find({ business: businessId, customer: customer._id, status: { $ne: 'draft' } })
        .sort({ invoiceDate: -1 })
        .limit(100)
        .lean(),
      BusinessPayment.find({ business: businessId, customer: customer._id })
        .sort({ paidAt: -1 })
        .limit(50)
        .populate('invoice', 'invoiceNumber')
        .lean()
    ]);

    return res.json({ success: true, customer, invoices, payments });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load customer dashboard.' });
  }
};

// GET /api/business/invoices/:invoiceId/view (Shared invoice link viewer)
const getSharedInvoiceById = async (req, res) => {
  try {
    const { invoiceId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(invoiceId)) {
      return res.status(400).json({ success: false, message: 'Invalid invoice ID.' });
    }
    const invoice = await BusinessInvoice.findById(invoiceId).lean();
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found.' });
    }

    const business = await Business.findById(invoice.business).lean();
    if (!business || business.status === 'deleted') {
      return res.status(404).json({ success: false, message: 'Business not found.' });
    }

    const myId = req.user._id.toString();
    let authorized = business.owner.toString() === myId;
    if (!authorized) {
      const BusinessMember = require('../models/BusinessMember');
      const staff = await BusinessMember.findOne({ business: business._id, user: req.user._id, status: 'active' }).lean();
      if (staff && (staff.permissions?.invoices || staff.permissions?.billing)) {
        authorized = true;
      }
    }
    if (!authorized && invoice.customer) {
      const cust = await BusinessCustomer.findOne({ _id: invoice.customer, linkedUser: req.user._id }).lean();
      if (cust) authorized = true;
    }

    if (!authorized) {
      return res.status(403).json({ success: false, message: 'You are not authorized to view this invoice.' });
    }

    return res.json({ success: true, invoice, business });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load invoice.' });
  }
};

// GET /api/business/stories/feed
const getMyBusinessStoriesFeed = async (req, res) => {
  try {
    const userId = req.user._id;
    const [owned, memberships, customerLinks] = await Promise.all([
      Business.find({ owner: userId, status: 'active' }).select('_id name businessCode logoUrl category').lean(),
      BusinessMember.find({ user: userId, status: 'active' }).select('business').lean(),
      BusinessCustomer.find({ linkedUser: userId, membershipStatus: 'active' }).select('business').lean()
    ]);

    const ownedSet = new Set(owned.map((b) => b._id.toString()));
    const staffSet = new Set(memberships.map((m) => m.business?.toString()).filter(Boolean));
    const customerSet = new Set(customerLinks.map((c) => c.business?.toString()).filter(Boolean));
    const bizIdSet = new Set([...ownedSet, ...staffSet, ...customerSet]);

    if (bizIdSet.size === 0) {
      return res.json({ success: true, businessStories: [] });
    }

    const bizIds = Array.from(bizIdSet);
    const [businesses, stories] = await Promise.all([
      Business.find({ _id: { $in: bizIds }, status: 'active' })
        .select('_id name businessCode logoUrl category')
        .lean(),
      BusinessStory.find({
        business: { $in: bizIds },
        isDeleted: { $ne: true },
        expiresAt: { $gt: new Date() }
      })
        .sort({ createdAt: 1 })
        .populate('createdBy', 'username nickname')
        .lean()
    ]);

    const bizMap = new Map(businesses.map((b) => [b._id.toString(), b]));
    const grouped = new Map();
    const myIdStr = userId.toString();

    for (const s of stories) {
      const bid = s.business?.toString();
      const biz = bizMap.get(bid);
      if (!biz) continue;

      const isOwner = ownedSet.has(bid);
      const isStaff = staffSet.has(bid);
      const isCustomer = customerSet.has(bid);
      const vis = s.visibility || 'only_customers';

      if (vis === 'only_customers' || vis === 'customers') {
        if (!isCustomer && !isOwner) continue;
      } else if (vis === 'staff') {
        if (!isStaff && !isOwner) continue;
      } else if (vis === 'customers_and_staff') {
        if (!isCustomer && !isStaff && !isOwner) continue;
      }
      if (!grouped.has(bid)) {
        grouped.set(bid, {
          business: biz,
          stories: [],
          hasUnviewed: false,
          latestCreatedAt: s.createdAt
        });
      }
      const hasViewed = Array.isArray(s.views) && s.views.some((v) => v.user?.toString() === myIdStr);
      const entry = grouped.get(bid);
      entry.stories.push({ ...s, hasViewed });
      if (!hasViewed) entry.hasUnviewed = true;
      if (new Date(s.createdAt) > new Date(entry.latestCreatedAt)) {
        entry.latestCreatedAt = s.createdAt;
      }
    }

    return res.json({
      success: true,
      businessStories: Array.from(grouped.values()).sort(
        (a, b) => new Date(b.latestCreatedAt) - new Date(a.latestCreatedAt)
      )
    });
  } catch (err) {
    console.error('[business] getMyBusinessStoriesFeed:', err);
    return res.status(500).json({ success: false, message: 'Failed to load business stories feed.' });
  }
};

// POST /api/business/:businessId/stories/:storyId/reply
const replyToStory = async (req, res) => {
  try {
    const cleanMessage = String(req.body?.message || '').trim();
    if (!cleanMessage) {
      return res.status(400).json({ success: false, message: 'Reply message cannot be empty.' });
    }

    const story = await BusinessStory.findOne({ _id: req.params.storyId, business: req.business._id });
    if (!story || (story.expiresAt && new Date(story.expiresAt) <= new Date())) {
      return res.status(404).json({ success: false, message: 'Business story not found or expired.' });
    }

    const currentUserId = req.user._id;
    let recipientId = req.business.owner;
    if (recipientId.toString() === currentUserId.toString() && story.createdBy && story.createdBy.toString() !== currentUserId.toString()) {
      recipientId = story.createdBy;
    }
    if (!recipientId || recipientId.toString() === currentUserId.toString()) {
      return res.status(400).json({ success: false, message: 'Cannot reply to your own business story.' });
    }

    let conversation = await Conversation.findOne({
      type: 'private',
      participants: { $all: [currentUserId, recipientId], $size: 2 }
    });

    if (!conversation) {
      conversation = await Conversation.create({
        type: 'private',
        participants: [currentUserId, recipientId],
        isEncrypted: false,
        unreadCounts: {
          [currentUserId.toString()]: 0,
          [recipientId.toString()]: 0
        }
      });
    }

    const newMsg = await Message.create({
      conversation: conversation._id,
      sender: currentUserId,
      content: cleanMessage,
      messageType: 'text',
      isEncrypted: false,
      storyReply: {
        statusId: story._id,
        storyText: story.text || '',
        storyMediaUrl: story.mediaUrl || '',
        storyType: story.mediaType || 'text',
        authorName: req.business.name || 'Business',
        isAdminStory: false
      }
    });

    const populatedMsg = await Message.findById(newMsg._id)
      .populate('sender', 'username nickname avatar email')
      .lean();

    conversation.lastMessage = newMsg._id;
    conversation.unreadCounts = conversation.unreadCounts || {};
    conversation.unreadCounts[recipientId.toString()] = (conversation.unreadCounts[recipientId.toString()] || 0) + 1;
    if (conversation.deletedFor && conversation.deletedFor.length > 0) {
      conversation.deletedFor = conversation.deletedFor.filter((uid) => uid.toString() !== currentUserId.toString() && uid.toString() !== recipientId.toString());
    }
    conversation.markModified('unreadCounts');
    await conversation.save();

    if (!story.views.some((v) => v.user?.toString() === currentUserId.toString())) {
      story.views.push({ user: currentUserId, viewedAt: new Date() });
      await story.save();
    }

    await Notification.create({
      recipient: recipientId,
      sender: currentUserId,
      type: 'message',
      title: `${req.user.nickname || req.user.username} replied to ${req.business.name} story`,
      body: cleanMessage.slice(0, 120),
      link: '/chat'
    }).catch(() => {});

    const io = req.app.get('io');
    if (io) {
      const convIdStr = conversation._id.toString();
      const recStr = recipientId.toString();
      const curStr = currentUserId.toString();
      io.to(convIdStr).emit('message:received', populatedMsg);
      io.to(convIdStr).emit('message:new', populatedMsg);
      io.to(`user:${recStr}`).emit('message:received', populatedMsg);
      io.to(`user:${recStr}`).emit('message:new', populatedMsg);
      io.to(recStr).emit('message:received', populatedMsg);
      io.to(recStr).emit('message:new', populatedMsg);
      io.to(`user:${curStr}`).emit('message:received', populatedMsg);
      io.to(`user:${curStr}`).emit('message:new', populatedMsg);
    }

    return res.status(201).json({
      success: true,
      message: 'Reply sent to business owner.',
      reply: populatedMsg,
      conversationId: conversation._id
    });
  } catch (err) {
    console.error('[business] replyToStory:', err);
    return res.status(500).json({ success: false, message: 'Failed to send business story reply.' });
  }
};

module.exports = {
  getMyBusinessStoriesFeed,
  replyToStory,
  getBillingSuggestions,
  previewInvoiceCalculation,
  createInvoice,
  getInvoices,
  recordInvoicePayment,
  revokeInvoicePayment,
  cancelInvoice,
  getAnnouncements,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
  getStories,
  getStoryHistory,
  createStory,
  viewStory,
  deleteStory,
  exportBusinessReport,
  getCustomerPortalSummary,
  getSharedInvoiceById
};
