const crypto = require('crypto');
const mongoose = require('mongoose');
const Business = require('../models/Business');
const { notifyAdminPanels } = require('../utils/adminNotify');
const BusinessMember = require('../models/BusinessMember');
const BusinessCustomer = require('../models/BusinessCustomer');
const BusinessProduct = require('../models/BusinessProduct');
const BusinessInventoryTransaction = require('../models/BusinessInventoryTransaction');
const BusinessInvoice = require('../models/BusinessInvoice');
const BusinessPayment = require('../models/BusinessPayment');
const BusinessAuditLog = require('../models/BusinessAuditLog');
const SystemConfig = require('../models/SystemConfig');
const User = require('../models/User');
const { INDIAN_STATES, resolveStateCode } = require('../utils/gstCalculator');
const { DEFAULT_UNITS, INDUSTRY_PRESETS } = require('../utils/industryPresets');

async function logBusinessAction(businessId, actorId, action, entityType, entityId, details) {
  try {
    await BusinessAuditLog.create({
      business: businessId,
      actor: actorId,
      action,
      entityType,
      entityId: entityId || null,
      details: details || ''
    });
  } catch {}
}

// GET /api/business/meta/presets
const getBusinessPresets = async (req, res) => {
  return res.json({
    success: true,
    industries: INDUSTRY_PRESETS,
    units: DEFAULT_UNITS,
    indianStates: INDIAN_STATES,
    gstRates: [0, 5, 12, 18, 28]
  });
};

// GET /api/business/my
const getMyBusinesses = async (req, res) => {
  try {
    const myId = req.user._id;
    const [owned, memberships, customerLinks] = await Promise.all([
      Business.find({ owner: myId, status: { $ne: 'deleted' } }).sort({ createdAt: -1 }).lean(),
      BusinessMember.find({ user: myId, status: 'active' }).populate('business').lean(),
      BusinessCustomer.find({ linkedUser: myId, membershipStatus: 'active' }).populate('business').lean()
    ]);

    const map = new Map();
    for (const b of owned) {
      map.set(b._id.toString(), { ...b, myRole: 'owner', myPermissions: null });
    }
    for (const m of memberships) {
      if (!m.business || m.business.status === 'deleted') continue;
      const bid = m.business._id.toString();
      if (!map.has(bid)) {
        map.set(bid, { ...m.business, myRole: m.role, myPermissions: m.permissions || {} });
      }
    }
    for (const c of customerLinks) {
      if (!c.business || c.business.status !== 'active') continue;
      const bid = c.business._id.toString();
      if (!map.has(bid)) {
        map.set(bid, { ...c.business, myRole: 'customer', myPermissions: {} });
      }
    }

    return res.json({ success: true, businesses: Array.from(map.values()) });
  } catch (err) {
    console.error('[business] getMyBusinesses:', err);
    return res.status(500).json({ success: false, message: 'Failed to load businesses.' });
  }
};

// POST /api/business
const createBusiness = async (req, res) => {
  try {
    const config = await SystemConfig.findOne({ key: 'system_settings' }).select('featureFlags').lean();
    const flags = config?.featureFlags || {};
    if (flags.businessManagementEnabled === false || flags.businessCreationEnabled === false) {
      return res.status(403).json({ success: false, message: 'Business Room creation is disabled by administrator.' });
    }

    const verificationRequired = flags.businessVerificationRequired !== false;
    if (verificationRequired && req.user.role !== 'admin') {
      if (req.user.businessAccess?.status !== 'approved') {
        return res.status(403).json({
          success: false,
          verificationRequired: true,
          message: 'Admin verification is required before you can create a Business Room.'
        });
      }
    }

    const maxPerUser = Number(flags.maxBusinessesPerUser) || 5;
    const existingCount = await Business.countDocuments({ owner: req.user._id, status: { $ne: 'deleted' } });
    if (existingCount >= maxPerUser && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: `You have reached the maximum limit of ${maxPerUser} Business Rooms.`
      });
    }

    const {
      name,
      legalName,
      logoUrl,
      description,
      category,
      phone,
      email,
      address,
      city,
      state,
      pinCode,
      gstRegistered,
      gstin,
      gstRegistrationType,
      website,
      joinMode
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Business name is required.' });
    }

    const preset = INDUSTRY_PRESETS[category] || INDUSTRY_PRESETS.Other;
    const requiresApproval = Boolean(flags.businessApprovalRequired) && req.user.role !== 'admin';
    const businessCode = `BIZ-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const inviteCode = crypto.randomBytes(5).toString('hex');
    const stateCode = resolveStateCode(state, gstin);

    const business = await Business.create({
      businessCode,
      inviteCode,
      owner: req.user._id,
      name: name.trim(),
      legalName: (legalName || name).trim(),
      logoUrl: logoUrl || '',
      description: (description || '').trim(),
      category: category || 'Retail Shop',
      phone: (phone || '').trim(),
      email: (email || '').trim().toLowerCase(),
      address: (address || '').trim(),
      city: (city || '').trim(),
      state: (state || '').trim(),
      stateCode,
      pinCode: (pinCode || '').trim(),
      website: (website || '').trim(),
      gstRegistered: Boolean(gstRegistered),
      gstin: (gstin || '').trim().toUpperCase(),
      gstRegistrationType: gstRegistered ? (gstRegistrationType || 'regular') : 'unregistered',
      joinMode: joinMode || 'invite_only',
      status: requiresApproval ? 'pending_approval' : 'active',
      invoiceSettings: {
        prefix: 'INV',
        nextSequence: 1,
        defaultTemplate: preset.defaultTemplate || 'gst_tax',
        customUnits: preset.units || DEFAULT_UNITS,
        customCategories: preset.categories || ['General']
      }
    });

    await BusinessMember.create({
      business: business._id,
      user: req.user._id,
      role: 'owner',
      title: 'Owner',
      status: 'active',
      permissions: {
        dashboard: true,
        customers: true,
        products: true,
        inventory: true,
        billing: true,
        invoices: true,
        payments: true,
        announcements: true,
        stories: true,
        reports: true,
        settings: true,
        staff: true
      }
    });

    await logBusinessAction(business._id, req.user._id, 'create_business', 'business', business._id, `Created business ${business.name}`);
    notifyAdminPanels(req.app.get('io'), { area: 'businesses', message: `New business created: ${business.name}` });

    return res.status(201).json({
      success: true,
      message: requiresApproval
        ? 'Business Room submitted for administrator approval.'
        : 'Business Room created successfully.',
      business: { ...business.toObject(), myRole: 'owner', myPermissions: null }
    });
  } catch (err) {
    console.error('[business] createBusiness:', err);
    return res.status(500).json({ success: false, message: 'Failed to create Business Room.' });
  }
};

// POST /api/business/join/:inviteCode
const joinBusinessByCode = async (req, res) => {
  try {
    const { inviteCode } = req.params;
    const business = await Business.findOne({ inviteCode, status: 'active' });
    if (!business) {
      return res.status(404).json({ success: false, message: 'Invalid or inactive business invite link.' });
    }
    if (business.joinMode === 'invite_only') {
      return res.status(403).json({ success: false, message: 'This business requires a direct invitation from the owner.' });
    }

    let customer = await BusinessCustomer.findOne({ business: business._id, linkedUser: req.user._id });
    if (customer && customer.membershipStatus === 'active') {
      return res.json({ success: true, message: 'You are already connected to this business.', business });
    }

    const nextStatus = business.joinMode === 'approval' ? 'pending_approval' : 'active';
    if (!customer) {
      customer = await BusinessCustomer.create({
        business: business._id,
        linkedUser: req.user._id,
        name: req.user.nickname || req.user.username,
        email: req.user.email || '',
        membershipStatus: nextStatus
      });
    } else {
      customer.membershipStatus = nextStatus;
      await customer.save();
    }

    return res.json({
      success: true,
      message: nextStatus === 'pending_approval' ? 'Join request sent for business approval.' : `Joined ${business.name}.`,
      business
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to join business.' });
  }
};

// GET /api/business/:businessId
const getBusinessDetails = async (req, res) => {
  return res.json({
    success: true,
    business: {
      ...req.business.toObject(),
      myRole: req.businessRole,
      myPermissions: req.businessPermissions
    }
  });
};

// PUT /api/business/:businessId
const updateBusinessProfile = async (req, res) => {
  try {
    const b = req.business;
    const fields = [
      'name', 'legalName', 'logoUrl', 'description', 'category',
      'phone', 'email', 'address', 'city', 'state', 'pinCode',
      'website', 'gstRegistered', 'gstin', 'gstRegistrationType', 'joinMode'
    ];
    for (const f of fields) {
      if (req.body[f] !== undefined) {
        b[f] = typeof req.body[f] === 'string' ? req.body[f].trim() : req.body[f];
      }
    }
    if (req.body.logo !== undefined && req.body.logoUrl === undefined) {
      b.logoUrl = typeof req.body.logo === 'string' ? req.body.logo.trim() : '';
    }
    if (req.body.gstin !== undefined || req.body.state !== undefined) {
      b.stateCode = resolveStateCode(b.state, b.gstin);
    }
    if (req.body.invoiceSettings && typeof req.body.invoiceSettings === 'object') {
      const nextInvoiceSettings = { ...req.body.invoiceSettings };
      const incomingUpiQr = typeof nextInvoiceSettings.upiQrUrl === 'string' ? nextInvoiceSettings.upiQrUrl.trim() : '';
      const incomingUpiId = typeof nextInvoiceSettings.upiId === 'string' ? nextInvoiceSettings.upiId.trim() : '';
      const prevUpiQr = b.invoiceSettings?.upiQrUrl || '';
      const prevUpiId = b.invoiceSettings?.upiId || '';
      if ((incomingUpiQr && incomingUpiQr !== prevUpiQr) || (incomingUpiId && incomingUpiId !== prevUpiId)) {
        const config = await SystemConfig.findOne({ key: 'system_settings' }).lean();
        if (config?.featureFlags?.businessUpiQrEnabled === false) {
          return res.status(403).json({ success: false, message: 'Business UPI QR feature is disabled by PulseChat Admin' });
        }
      }
      const prevHistory = Array.isArray(b.invoiceSettings?.upiQrHistory) ? b.invoiceSettings.upiQrHistory : [];
      const submittedHistory = Array.isArray(nextInvoiceSettings.upiQrHistory)
        ? nextInvoiceSettings.upiQrHistory.filter((u) => typeof u === 'string' && u.trim())
        : prevHistory;
      const mergedHistory = [
        ...(incomingUpiQr ? [incomingUpiQr] : []),
        ...submittedHistory
      ].filter((u, idx, arr) => u && arr.indexOf(u) === idx).slice(0, 20);
      nextInvoiceSettings.upiQrHistory = mergedHistory;
      b.invoiceSettings = {
        ...(b.invoiceSettings?.toObject ? b.invoiceSettings.toObject() : b.invoiceSettings),
        ...nextInvoiceSettings
      };
      b.markModified('invoiceSettings');
    }
    await b.save();
    await logBusinessAction(b._id, req.user._id, 'update_business', 'business', b._id, 'Updated business profile/settings');
    return res.json({ success: true, business: b });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to update business.' });
  }
};

// GET /api/business/:businessId/dashboard
const getBusinessDashboard = async (req, res) => {
  try {
    const businessId = req.business._id;
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      totalCustomers,
      totalProducts,
      lowStockProducts,
      invoices,
      recentPayments,
      recentLogs
    ] = await Promise.all([
      BusinessCustomer.countDocuments({ business: businessId, membershipStatus: 'active' }),
      BusinessProduct.countDocuments({ business: businessId, isArchived: false }),
      BusinessProduct.find({
        business: businessId,
        isArchived: false,
        trackInventory: true,
        $expr: { $lte: ['$stock', '$minStockLevel'] }
      })
        .select('name sku stock minStockLevel unit sellingPrice')
        .limit(15)
        .lean(),
      BusinessInvoice.find({
        business: businessId,
        status: { $ne: 'cancelled' },
        invoiceType: { $nin: ['quotation', 'proforma'] }
      })
        .select('invoiceNumber invoiceDate grandTotal amountPaid balanceDue status customerSnapshot')
        .sort({ invoiceDate: -1 })
        .lean(),
      BusinessPayment.find({ business: businessId })
        .sort({ paidAt: -1 })
        .limit(8)
        .populate('invoice', 'invoiceNumber')
        .populate('customer', 'name')
        .lean(),
      BusinessAuditLog.find({ business: businessId })
        .sort({ createdAt: -1 })
        .limit(10)
        .populate('actor', 'username nickname')
        .lean()
    ]);

    let totalSales = 0;
    let todaysSales = 0;
    let monthlySales = 0;
    let paidInvoices = 0;
    let unpaidInvoices = 0;
    let outstandingPayments = 0;

    for (const inv of invoices) {
      if (inv.status === 'draft') continue;
      totalSales += inv.grandTotal || 0;
      const dt = new Date(inv.invoiceDate);
      if (dt >= startOfToday) todaysSales += inv.grandTotal || 0;
      if (dt >= startOfMonth) monthlySales += inv.grandTotal || 0;
      if (inv.status === 'paid') paidInvoices += 1;
      else unpaidInvoices += 1;
      outstandingPayments += inv.balanceDue || 0;
    }

    return res.json({
      success: true,
      stats: {
        totalCustomers,
        totalProducts,
        totalSales: Math.round(totalSales * 100) / 100,
        todaysSales: Math.round(todaysSales * 100) / 100,
        monthlySales: Math.round(monthlySales * 100) / 100,
        totalInvoices: invoices.length,
        paidInvoices,
        unpaidInvoices,
        outstandingPayments: Math.round(outstandingPayments * 100) / 100,
        lowStockCount: lowStockProducts.length
      },
      lowStockProducts,
      recentInvoices: invoices.slice(0, 8),
      recentPayments,
      recentActivity: recentLogs
    });
  } catch (err) {
    console.error('[business] dashboard:', err);
    return res.status(500).json({ success: false, message: 'Failed to load business dashboard.' });
  }
};

// ───────────── CUSTOMERS CRM ─────────────

// GET /api/business/:businessId/customers
const getCustomers = async (req, res) => {
  try {
    const businessId = req.business._id;
    const { search = '', type = 'all', page = 1, limit = 30 } = req.query;
    const filter = { business: businessId, membershipStatus: { $ne: 'removed' } };
    if (type !== 'all') filter.customerType = type;
    if (search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: rx }, { mobile: rx }, { email: rx }, { gstin: rx }];
    }

    const skip = (Math.max(1, Number(page)) - 1) * Math.min(100, Number(limit) || 30);
    const lim = Math.min(100, Number(limit) || 30);

    const [customers, total] = await Promise.all([
      BusinessCustomer.find(filter)
        .sort({ lastBilledAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(lim)
        .populate('linkedUser', 'username nickname avatar')
        .lean(),
      BusinessCustomer.countDocuments(filter)
    ]);

    return res.json({ success: true, customers, total });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load customers.' });
  }
};

// POST /api/business/:businessId/customers
const createCustomer = async (req, res) => {
  try {
    const businessId = req.business._id;
    const { linkedUserId, name, mobile, email, billingAddress, state, pinCode, gstin, customerType, notes } = req.body;

    let resolvedName = (name || '').trim();
    let resolvedEmail = (email || '').trim().toLowerCase();
    let resolvedMobile = (mobile || '').trim();
    let linkedUser = null;

    if (linkedUserId && mongoose.Types.ObjectId.isValid(linkedUserId)) {
      linkedUser = await User.findById(linkedUserId).select('_id username nickname email phone isOfficial').lean();
      if (linkedUser?.isOfficial) {
        return res.status(400).json({ success: false, message: 'PulseChat Official account cannot be added to a business.' });
      }
      if (linkedUser) {
        const dup = await BusinessCustomer.findOne({ business: businessId, linkedUser: linkedUser._id, membershipStatus: 'active' });
        if (dup) {
          return res.status(400).json({ success: false, message: 'This PulseChat user is already in your customer list.' });
        }
        if (!resolvedName) resolvedName = linkedUser.nickname || linkedUser.username;
        if (!resolvedEmail) resolvedEmail = linkedUser.email || '';
        if (!resolvedMobile) resolvedMobile = linkedUser.phone || '';
      }
    }

    if (!resolvedName) {
      return res.status(400).json({ success: false, message: 'Customer name is required.' });
    }

    const customer = await BusinessCustomer.create({
      business: businessId,
      linkedUser: linkedUser?._id || null,
      name: resolvedName,
      mobile: resolvedMobile,
      email: resolvedEmail,
      billingAddress: (billingAddress || '').trim(),
      state: (state || '').trim(),
      stateCode: resolveStateCode(state, gstin),
      pinCode: (pinCode || '').trim(),
      gstin: (gstin || '').trim().toUpperCase(),
      customerType: customerType || (gstin ? 'registered_gst' : 'retail'),
      notes: (notes || '').trim(),
      membershipStatus: 'active'
    });

    await logBusinessAction(businessId, req.user._id, 'create_customer', 'customer', customer._id, `Added customer ${customer.name}`);
    const io = req.app.get('io');
    if (io && linkedUser?._id) {
      io.to(`user:${linkedUser._id.toString()}`).emit('business:customer_updated', {
        businessId: businessId.toString()
      });
    }
    return res.status(201).json({ success: true, customer });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to add customer.' });
  }
};

// PUT /api/business/:businessId/customers/:customerId
const updateCustomer = async (req, res) => {
  try {
    const customer = await BusinessCustomer.findOne({ _id: req.params.customerId, business: req.business._id });
    if (!customer) return res.status(404).json({ success: false, message: 'Customer not found.' });

    const fields = ['name', 'mobile', 'email', 'billingAddress', 'state', 'pinCode', 'gstin', 'customerType', 'notes', 'membershipStatus'];
    for (const f of fields) {
      if (req.body[f] !== undefined) {
        customer[f] = typeof req.body[f] === 'string' ? req.body[f].trim() : req.body[f];
      }
    }
    customer.stateCode = resolveStateCode(customer.state, customer.gstin);
    await customer.save();

    await logBusinessAction(req.business._id, req.user._id, 'update_customer', 'customer', customer._id, `Updated customer ${customer.name}`);
    return res.json({ success: true, customer });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to update customer.' });
  }
};

// DELETE /api/business/:businessId/customers/:customerId
const removeCustomer = async (req, res) => {
  try {
    const customer = await BusinessCustomer.findOne({ _id: req.params.customerId, business: req.business._id });
    if (!customer) return res.status(404).json({ success: false, message: 'Customer not found.' });
    customer.membershipStatus = 'removed';
    await customer.save();
    await logBusinessAction(req.business._id, req.user._id, 'remove_customer', 'customer', customer._id, `Removed customer ${customer.name}`);
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to remove customer.' });
  }
};

// GET /api/business/:businessId/customers/:customerId/history
const getCustomerHistory = async (req, res) => {
  try {
    const customer = await BusinessCustomer.findOne({ _id: req.params.customerId, business: req.business._id }).lean();
    if (!customer) return res.status(404).json({ success: false, message: 'Customer not found.' });

    const [invoices, payments] = await Promise.all([
      BusinessInvoice.find({ business: req.business._id, customer: customer._id })
        .sort({ invoiceDate: -1 })
        .limit(50)
        .lean(),
      BusinessPayment.find({ business: req.business._id, customer: customer._id })
        .sort({ paidAt: -1 })
        .limit(50)
        .populate('invoice', 'invoiceNumber')
        .lean()
    ]);

    return res.json({ success: true, customer, invoices, payments });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load customer history.' });
  }
};

// ───────────── PRODUCTS & INVENTORY ─────────────

// GET /api/business/:businessId/products
const getProducts = async (req, res) => {
  try {
    const { search = '', category = 'all', lowStock = 'false', includeArchived = 'false' } = req.query;
    const filter = { business: req.business._id };
    if (includeArchived !== 'true') filter.isArchived = false;
    if (category !== 'all') filter.category = category;
    if (lowStock === 'true') {
      filter.trackInventory = true;
      filter.$expr = { $lte: ['$stock', '$minStockLevel'] };
    }
    if (search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: rx }, { sku: rx }, { barcode: rx }, { category: rx }];
    }

    const products = await BusinessProduct.find(filter).sort({ updatedAt: -1 }).lean();
    return res.json({ success: true, products });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load products.' });
  }
};

// POST /api/business/:businessId/products
const createProduct = async (req, res) => {
  try {
    const {
      name, imageUrl, description, sku, barcode, category, hsnSac,
      purchasePrice, sellingPrice, gstRate, taxCategory, unit, stock, minStockLevel, trackInventory, isAvailable
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Product name is required.' });
    }

    const initialStock = Number(stock) || 0;
    const product = await BusinessProduct.create({
      business: req.business._id,
      name: name.trim(),
      imageUrl: imageUrl || '',
      description: (description || '').trim(),
      sku: (sku || '').trim().toUpperCase(),
      barcode: (barcode || '').trim(),
      category: (category || 'General').trim(),
      hsnSac: (hsnSac || '').trim(),
      purchasePrice: Math.max(0, Number(purchasePrice) || 0),
      sellingPrice: Math.max(0, Number(sellingPrice) || 0),
      gstRate: Math.max(0, Number(gstRate) || 0),
      taxCategory: taxCategory || 'taxable',
      unit: (unit || 'PCS').trim().toUpperCase(),
      stock: initialStock,
      minStockLevel: Math.max(0, Number(minStockLevel) || 0),
      trackInventory: trackInventory !== false,
      isAvailable: isAvailable !== false
    });

    if (initialStock !== 0 && product.trackInventory) {
      await BusinessInventoryTransaction.create({
        business: req.business._id,
        product: product._id,
        type: 'stock_in',
        quantityChange: initialStock,
        previousStock: 0,
        newStock: initialStock,
        referenceType: 'initial',
        note: 'Initial opening stock',
        performedBy: req.user._id
      });
    }

    await logBusinessAction(req.business._id, req.user._id, 'create_product', 'product', product._id, `Added product ${product.name}`);
    return res.status(201).json({ success: true, product });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to add product.' });
  }
};

// PUT /api/business/:businessId/products/:productId
const updateProduct = async (req, res) => {
  try {
    const product = await BusinessProduct.findOne({ _id: req.params.productId, business: req.business._id });
    if (!product) return res.status(404).json({ success: false, message: 'Product not found.' });

    const fields = [
      'name', 'imageUrl', 'description', 'sku', 'barcode', 'category', 'hsnSac',
      'purchasePrice', 'sellingPrice', 'gstRate', 'taxCategory', 'unit',
      'minStockLevel', 'trackInventory', 'isAvailable', 'isArchived'
    ];
    for (const f of fields) {
      if (req.body[f] !== undefined) {
        product[f] = typeof req.body[f] === 'string' ? req.body[f].trim() : req.body[f];
      }
    }
    await product.save();
    await logBusinessAction(req.business._id, req.user._id, 'update_product', 'product', product._id, `Updated product ${product.name}`);
    return res.json({ success: true, product });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to update product.' });
  }
};

// POST /api/business/:businessId/products/:productId/stock
const adjustProductStock = async (req, res) => {
  try {
    const { type, quantity, note } = req.body; // type: 'stock_in' | 'stock_out' | 'adjustment'
    const qty = Number(quantity);
    if (!['stock_in', 'stock_out', 'adjustment'].includes(type) || Number.isNaN(qty)) {
      return res.status(400).json({ success: false, message: 'Valid stock adjustment type and quantity are required.' });
    }

    const product = await BusinessProduct.findOne({ _id: req.params.productId, business: req.business._id });
    if (!product) return res.status(404).json({ success: false, message: 'Product not found.' });

    const prev = product.stock || 0;
    let delta = qty;
    let next = prev;
    if (type === 'stock_in') {
      delta = Math.abs(qty);
      next = prev + delta;
    } else if (type === 'stock_out') {
      delta = -Math.abs(qty);
      next = Math.max(0, prev + delta);
    } else {
      next = Math.max(0, qty);
      delta = next - prev;
    }

    product.stock = next;
    await product.save();

    const tx = await BusinessInventoryTransaction.create({
      business: req.business._id,
      product: product._id,
      type,
      quantityChange: delta,
      previousStock: prev,
      newStock: next,
      referenceType: 'manual',
      note: (note || '').trim(),
      performedBy: req.user._id
    });

    await logBusinessAction(
      req.business._id,
      req.user._id,
      'stock_adjustment',
      'product',
      product._id,
      `${product.name}: ${prev} → ${next} (${type})`
    );
    return res.json({ success: true, product, transaction: tx });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to adjust stock.' });
  }
};

// GET /api/business/:businessId/inventory/history
const getInventoryHistory = async (req, res) => {
  try {
    const transactions = await BusinessInventoryTransaction.find({ business: req.business._id })
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('product', 'name sku unit')
      .populate('performedBy', 'username nickname')
      .lean();
    return res.json({ success: true, transactions });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load inventory history.' });
  }
};

// ───────────── STAFF & AUDIT LOGS ─────────────

// GET /api/business/:businessId/staff
const getBusinessStaff = async (req, res) => {
  try {
    const [members, logs] = await Promise.all([
      BusinessMember.find({ business: req.business._id })
        .populate('user', 'username nickname email avatar')
        .sort({ role: 1, createdAt: 1 })
        .lean(),
      BusinessAuditLog.find({ business: req.business._id })
        .populate('actor', 'username nickname')
        .sort({ createdAt: -1 })
        .limit(50)
        .lean()
    ]);
    return res.json({ success: true, members, logs });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load staff.' });
  }
};

// POST /api/business/:businessId/staff
const addBusinessStaff = async (req, res) => {
  try {
    const { userId, title, permissions } = req.body;
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ success: false, message: 'Valid PulseChat user is required.' });
    }
    const targetUser = await User.findById(userId).select('_id username nickname isOfficial').lean();
    if (!targetUser) return res.status(404).json({ success: false, message: 'User not found.' });
    if (targetUser.isOfficial) {
      return res.status(400).json({ success: false, message: 'PulseChat Official account cannot be added as business staff.' });
    }

    const member = await BusinessMember.findOneAndUpdate(
      { business: req.business._id, user: userId },
      {
        role: 'staff',
        title: (title || 'Staff Member').trim(),
        status: 'active',
        permissions: permissions || {},
        invitedBy: req.user._id
      },
      { upsert: true, new: true }
    ).populate('user', 'username nickname email avatar');

    await logBusinessAction(
      req.business._id,
      req.user._id,
      'add_staff',
      'staff',
      targetUser._id,
      `Added staff @${targetUser.username} (${member.title})`
    );
    return res.status(201).json({ success: true, member });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to add staff member.' });
  }
};

// PUT /api/business/:businessId/staff/:memberId
const updateBusinessStaff = async (req, res) => {
  try {
    const member = await BusinessMember.findOne({ _id: req.params.memberId, business: req.business._id });
    if (!member) return res.status(404).json({ success: false, message: 'Staff member not found.' });
    if (member.role === 'owner') return res.status(400).json({ success: false, message: 'Cannot modify owner permissions.' });

    if (req.body.title !== undefined) member.title = String(req.body.title).trim();
    if (req.body.status !== undefined) member.status = req.body.status;
    if (req.body.permissions && typeof req.body.permissions === 'object') {
      const currentPerms =
        member.permissions && typeof member.permissions.toObject === 'function'
          ? member.permissions.toObject()
          : member.permissions || {};
      member.permissions = { ...currentPerms, ...req.body.permissions };
      member.markModified('permissions');
    }
    await member.save();
    await logBusinessAction(req.business._id, req.user._id, 'update_staff', 'staff', member.user, `Updated staff permissions`);
    return res.json({ success: true, member });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to update staff member.' });
  }
};

// DELETE /api/business/:businessId/staff/:memberId
const removeBusinessStaff = async (req, res) => {
  try {
    const member = await BusinessMember.findOne({ _id: req.params.memberId, business: req.business._id });
    if (!member) return res.status(404).json({ success: false, message: 'Staff member not found.' });
    if (member.role === 'owner') return res.status(400).json({ success: false, message: 'Cannot remove business owner.' });
    await member.deleteOne();
    await logBusinessAction(req.business._id, req.user._id, 'remove_staff', 'staff', member.user, 'Removed staff member');
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to remove staff member.' });
  }
};

// GET /api/business/access/status
const getBusinessAccessStatus = async (req, res) => {
  try {
    const [config, user] = await Promise.all([
      SystemConfig.findOne({ key: 'system_settings' }).select('featureFlags').lean(),
      User.findById(req.user._id).select('businessAccess role').lean()
    ]);
    const flags = config?.featureFlags || {};
    const verificationRequired = flags.businessVerificationRequired !== false;
    return res.json({
      success: true,
      verificationRequired,
      isAdmin: user?.role === 'admin',
      businessAccess: user?.businessAccess || { status: 'none' }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load verification status.' });
  }
};

// POST /api/business/access/request
const requestBusinessAccess = async (req, res) => {
  try {
    const { businessName = '', businessCategory = '', reason = '' } = req.body;
    if (!businessName.trim()) {
      return res.status(400).json({ success: false, message: 'Business name is required for verification.' });
    }
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

    if (user.businessAccess?.status === 'approved') {
      return res.json({ success: true, businessAccess: user.businessAccess, message: 'Already verified.' });
    }
    if (user.businessAccess?.status === 'pending') {
      return res.status(400).json({ success: false, message: 'Your verification request is already pending admin review.' });
    }

    user.businessAccess = {
      ...(user.businessAccess?.toObject ? user.businessAccess.toObject() : user.businessAccess || {}),
      status: 'pending',
      requestedAt: new Date(),
      businessName: businessName.trim(),
      businessCategory: (businessCategory || 'Retail Shop').trim(),
      reason: String(reason || '').trim(),
      rejectionReason: ''
    };
    user.markModified('businessAccess');
    await user.save();

    const io = req.app.get('io');
    if (io) {
      io.emit('admin:business_access_updated', { userId: user._id.toString() });
      notifyAdminPanels(io, { area: 'businesses', message: `New business access request from @${user.username}` });
    }

    return res.status(201).json({
      success: true,
      businessAccess: user.businessAccess,
      message: 'Verification request submitted. You can create Business Rooms once an admin approves it.'
    });
  } catch (err) {
    console.error('[business] requestBusinessAccess:', err);
    return res.status(500).json({ success: false, message: 'Failed to submit verification request.' });
  }
};

// POST /api/business/:businessId/clean (Owner only)
const cleanBusinessHistory = async (req, res) => {
  try {
    const businessId = req.business._id;
    const targets = Array.isArray(req.body?.targets) && req.body.targets.length > 0
      ? req.body.targets
      : ['all'];
    const cleanAll = targets.includes('all');

    const BusinessAnnouncement = require('../models/BusinessAnnouncement');
    const BusinessStory = require('../models/BusinessStory');
    const BusinessRecurringRule = require('../models/BusinessRecurringRule');

    const summary = {};
    if (cleanAll || targets.includes('invoices')) {
      const r = await BusinessInvoice.deleteMany({ business: businessId });
      summary.invoices = r.deletedCount || 0;
    }
    if (cleanAll || targets.includes('payments')) {
      const r = await BusinessPayment.deleteMany({ business: businessId });
      summary.payments = r.deletedCount || 0;
    }
    if (cleanAll || targets.includes('inventory')) {
      const r = await BusinessInventoryTransaction.deleteMany({ business: businessId });
      summary.inventory = r.deletedCount || 0;
    }
    if (cleanAll || targets.includes('announcements')) {
      const r = await BusinessAnnouncement.deleteMany({ business: businessId });
      summary.announcements = r.deletedCount || 0;
    }
    if (cleanAll || targets.includes('stories')) {
      const r = await BusinessStory.deleteMany({ business: businessId });
      summary.stories = r.deletedCount || 0;
    }
    if (cleanAll || targets.includes('audit_logs')) {
      const r = await BusinessAuditLog.deleteMany({ business: businessId });
      summary.auditLogs = r.deletedCount || 0;
    }
    if (cleanAll || targets.includes('automation')) {
      const r = await BusinessRecurringRule.deleteMany({ business: businessId });
      summary.automationRules = r.deletedCount || 0;
    }

    await logBusinessAction(
      businessId,
      req.user._id,
      'clean_business_history',
      'business',
      businessId,
      `Cleaned business history (${targets.join(', ')})`
    );

    return res.json({ success: true, message: 'Selected business history cleaned.', summary });
  } catch (err) {
    console.error('[business] cleanBusinessHistory:', err);
    return res.status(500).json({ success: false, message: 'Failed to clean business history.' });
  }
};

// DELETE /api/business/:businessId (Owner moves Business to Trash DB; Super Admin permanently deletes)
const softDeleteBusiness = async (req, res) => {
  try {
    const b = req.business;
    b.status = 'deleted';
    b.statusReason = String(req.body?.reason || 'Deleted by business owner').trim();
    b.deletedAt = new Date();
    b.deletedBy = req.user._id;
    await b.save();

    await logBusinessAction(
      b._id,
      req.user._id,
      'move_to_trash',
      'business',
      b._id,
      'Business moved to Trash DB by owner'
    );

    return res.json({
      success: true,
      message: 'Business moved to Trash DB. Only PulseChat Super Admin can permanently delete or restore it.'
    });
  } catch (err) {
    console.error('[business] softDeleteBusiness:', err);
    return res.status(500).json({ success: false, message: 'Failed to move business to Trash.' });
  }
};

// POST /api/business/:businessId/old-data-requests (Owner requests old business data)
const requestBusinessOldData = async (req, res) => {
  try {
    const EntityDataRequest = require('../models/EntityDataRequest');
    const { resolveDurationRange } = require('../utils/durationHelper');
    const { durationPreset = '1_year', dateFrom, dateTo, categories = ['invoices', 'customers', 'products', 'payments'], reason = '' } = req.body;

    const range = resolveDurationRange({ durationPreset, dateFrom, dateTo });
    const doc = await EntityDataRequest.create({
      entityType: 'business',
      business: req.business._id,
      entityName: req.business.name,
      requestedBy: req.user._id,
      durationPreset: range.durationPreset,
      dateFrom: range.dateFrom,
      dateTo: range.dateTo,
      requestedCategories: Array.isArray(categories) && categories.length > 0 ? categories : ['invoices', 'customers', 'products', 'payments'],
      reason: String(reason || '').trim().slice(0, 500)
    });

    await logBusinessAction(req.business._id, req.user._id, 'request_old_data', 'business', doc._id, `Requested old business data (${range.durationPreset})`);
    notifyAdminPanels(req.app.get('io'), { area: 'entity-data-requests', message: `New business data request: ${req.business.name}` });
    return res.status(201).json({ success: true, request: doc });
  } catch (err) {
    console.error('[business] requestBusinessOldData:', err);
    return res.status(500).json({ success: false, message: 'Failed to submit old data request.' });
  }
};

// GET /api/business/:businessId/old-data-requests
const getBusinessOldDataRequests = async (req, res) => {
  try {
    const EntityDataRequest = require('../models/EntityDataRequest');
    const requests = await EntityDataRequest.find({
      entityType: 'business',
      business: req.business._id
    })
      .sort({ createdAt: -1 })
      .lean();
    return res.json({ success: true, requests });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load old data requests.' });
  }
};

// GET /api/business/:businessId/old-data-requests/:reqId/download
const downloadBusinessOldData = async (req, res) => {
  try {
    const EntityDataRequest = require('../models/EntityDataRequest');
    const { buildDateFilter } = require('../utils/durationHelper');
    const requestDoc = await EntityDataRequest.findOne({
      _id: req.params.reqId,
      entityType: 'business',
      business: req.business._id
    }).lean();

    if (!requestDoc) return res.status(404).json({ success: false, message: 'Request not found.' });
    if (requestDoc.status !== 'approved') {
      return res.status(403).json({ success: false, message: 'Request has not been approved by PulseChat Admin yet.' });
    }

    const cats = requestDoc.requestedCategories || [];
    const createdFilter = buildDateFilter('createdAt', requestDoc.dateFrom, requestDoc.dateTo);
    const invoiceDateFilter = buildDateFilter('invoiceDate', requestDoc.dateFrom, requestDoc.dateTo);

    const payload = {
      business: { id: req.business._id, name: req.business.name, businessCode: req.business.businessCode },
      durationPreset: requestDoc.durationPreset,
      dateFrom: requestDoc.dateFrom,
      dateTo: requestDoc.dateTo,
      exportedAt: new Date().toISOString(),
      data: {}
    };

    if (cats.includes('invoices')) {
      payload.data.invoices = await BusinessInvoice.find({ business: req.business._id, ...invoiceDateFilter }).sort({ invoiceDate: -1 }).lean();
    }
    if (cats.includes('customers')) {
      payload.data.customers = await BusinessCustomer.find({ business: req.business._id, ...createdFilter }).sort({ createdAt: -1 }).lean();
    }
    if (cats.includes('products')) {
      payload.data.products = await BusinessProduct.find({ business: req.business._id, ...createdFilter }).sort({ createdAt: -1 }).lean();
    }
    if (cats.includes('payments')) {
      payload.data.payments = await BusinessPayment.find({ business: req.business._id, ...createdFilter }).sort({ createdAt: -1 }).lean();
    }
    if (cats.includes('inventory')) {
      payload.data.inventoryTransactions = await BusinessInventoryTransaction.find({ business: req.business._id, ...createdFilter }).sort({ createdAt: -1 }).lean();
    }
    if (cats.includes('audit_logs')) {
      payload.data.auditLogs = await BusinessAuditLog.find({ business: req.business._id, ...createdFilter }).sort({ createdAt: -1 }).lean();
    }

    return res.json({ success: true, exportPackage: payload });
  } catch (err) {
    console.error('[business] downloadBusinessOldData:', err);
    return res.status(500).json({ success: false, message: 'Failed to export approved old business data.' });
  }
};

module.exports = {
  logBusinessAction,
  getBusinessPresets,
  getBusinessAccessStatus,
  requestBusinessAccess,
  getMyBusinesses,
  createBusiness,
  joinBusinessByCode,
  getBusinessDetails,
  updateBusinessProfile,
  getBusinessDashboard,
  getCustomers,
  createCustomer,
  updateCustomer,
  removeCustomer,
  getCustomerHistory,
  getProducts,
  createProduct,
  updateProduct,
  adjustProductStock,
  getInventoryHistory,
  getBusinessStaff,
  addBusinessStaff,
  updateBusinessStaff,
  removeBusinessStaff,
  cleanBusinessHistory,
  softDeleteBusiness,
  requestBusinessOldData,
  getBusinessOldDataRequests,
  downloadBusinessOldData
};
