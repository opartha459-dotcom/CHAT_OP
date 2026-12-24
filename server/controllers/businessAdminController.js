const Business = require('../models/Business');
const BusinessInvoice = require('../models/BusinessInvoice');
const BusinessCustomer = require('../models/BusinessCustomer');
const BusinessProduct = require('../models/BusinessProduct');
const BusinessPayment = require('../models/BusinessPayment');
const BusinessMember = require('../models/BusinessMember');
const BusinessAnnouncement = require('../models/BusinessAnnouncement');
const BusinessStory = require('../models/BusinessStory');
const BusinessAuditLog = require('../models/BusinessAuditLog');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');

// GET /api/admin/businesses
const getAdminBusinesses = async (req, res) => {
  try {
    const { status = 'all', search = '' } = req.query;
    const filter = {};
    if (status !== 'all') filter.status = status;
    else filter.status = { $ne: 'deleted' };

    if (search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: rx }, { businessCode: rx }, { category: rx }, { gstin: rx }];
    }

    const [businesses, totalBusinesses, activeCount, pendingCount, suspendedCount, bannedCount, totalInvoices, totalCustomers, totalProducts] = await Promise.all([
      Business.find(filter)
        .populate('owner', 'username nickname email avatar businessAccess')
        .sort({ createdAt: -1 })
        .limit(200)
        .lean(),
      Business.countDocuments({ status: { $ne: 'deleted' } }),
      Business.countDocuments({ status: 'active' }),
      Business.countDocuments({ status: 'pending_approval' }),
      Business.countDocuments({ status: 'suspended' }),
      Business.countDocuments({ status: 'banned' }),
      BusinessInvoice.countDocuments({ status: { $ne: 'cancelled' } }),
      BusinessCustomer.countDocuments({ membershipStatus: 'active' }),
      BusinessProduct.countDocuments({ isArchived: false })
    ]);

    return res.json({
      success: true,
      businesses,
      stats: {
        totalBusinesses,
        activeCount,
        pendingCount,
        suspendedCount,
        bannedCount,
        totalInvoices,
        totalCustomers,
        totalProducts
      }
    });
  } catch (err) {
    console.error('[admin] getAdminBusinesses:', err);
    return res.status(500).json({ success: false, message: 'Failed to load businesses.' });
  }
};

// PUT /api/admin/businesses/:id/status
const updateAdminBusinessStatus = async (req, res) => {
  try {
    const { status, reason = '' } = req.body;
    if (!['active', 'suspended', 'banned', 'rejected', 'deleted'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid business status.' });
    }

    const business = await Business.findById(req.params.id);
    if (!business) {
      return res.status(404).json({ success: false, message: 'Business not found.' });
    }

    business.status = status;
    business.statusReason = String(reason || '').trim();
    await business.save();

    const io = req.app.get('io');
    if (io) {
      io.emit('business:status_updated', {
        businessId: business._id.toString(),
        status: business.status,
        statusReason: business.statusReason,
        ownerId: business.owner?.toString()
      });
      require('../utils/adminNotify').notifyAdminPanels(io, { area: 'businesses' });
    }

    await AuditLog.create({
      admin: req.user._id,
      action: `business_${status}`,
      target: business.owner,
      targetModel: 'User',
      details: `Set business "${business.name}" (${business.businessCode}) status to ${status}${business.statusReason ? `: ${business.statusReason}` : ''}`,
      ipAddress: req.ip
    }).catch(() => {});

    return res.json({ success: true, business });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to update business status.' });
  }
};

// GET /api/admin/business-access/requests
const getBusinessAccessRequests = async (req, res) => {
  try {
    const requests = await User.find({
      'businessAccess.status': { $in: ['pending', 'approved', 'rejected', 'revoked'] }
    })
      .select('username nickname email avatar businessAccess createdAt')
      .sort({ 'businessAccess.requestedAt': -1 })
      .lean();
    return res.json({ success: true, requests });
  } catch (err) {
    console.error('[admin] getBusinessAccessRequests:', err);
    return res.status(500).json({ success: false, message: 'Failed to load verification requests.' });
  }
};

// PUT /api/admin/business-access/:userId/review
const reviewBusinessAccessRequest = async (req, res) => {
  try {
    const { action, rejectionReason = '' } = req.body;
    if (!['approve', 'reject', 'revoke'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Invalid review action.' });
    }

    const target = await User.findById(req.params.userId);
    if (!target) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    if (!target.businessAccess) target.businessAccess = {};
    if (action === 'approve') {
      target.businessAccess.status = 'approved';
      target.businessAccess.rejectionReason = '';
    } else if (action === 'reject') {
      target.businessAccess.status = 'rejected';
      target.businessAccess.rejectionReason = String(rejectionReason || 'Verification criteria not met.').trim();
    } else {
      target.businessAccess.status = 'revoked';
      target.businessAccess.rejectionReason = String(rejectionReason || 'Business creation access revoked by admin.').trim();
    }
    target.businessAccess.reviewedAt = new Date();
    target.businessAccess.reviewedBy = req.user._id;
    target.markModified('businessAccess');
    await target.save();

    const io = req.app.get('io');
    if (io) {
      io.to(target._id.toString()).emit('business:access_updated', {
        businessAccess: target.businessAccess
      });
      require('../utils/adminNotify').notifyAdminPanels(io, { area: 'businesses' });
    }

    await AuditLog.create({
      admin: req.user._id,
      action: `business_access_${action}`,
      target: target._id,
      targetModel: 'User',
      details: `${action.toUpperCase()} business creator access for @${target.username}`,
      ipAddress: req.ip
    }).catch(() => {});

    return res.json({
      success: true,
      message: `Business creator request ${action}d.`,
      user: {
        _id: target._id,
        username: target.username,
        nickname: target.nickname,
        email: target.email,
        avatar: target.avatar,
        businessAccess: target.businessAccess
      }
    });
  } catch (err) {
    console.error('[admin] reviewBusinessAccessRequest:', err);
    return res.status(500).json({ success: false, message: 'Failed to review business access request.' });
  }
};

// GET /api/admin/businesses/:id/full-details
const getAdminBusinessFullDetails = async (req, res) => {
  try {
    const bizId = req.params.id;
    const business = await Business.findById(bizId)
      .populate('owner', 'username nickname email avatar')
      .lean();
    if (!business) {
      return res.status(404).json({ success: false, message: 'Business not found.' });
    }

    const [customers, products, invoices, payments, staff, announcements, stories, logs] = await Promise.all([
      BusinessCustomer.find({ business: bizId }).sort({ createdAt: -1 }).limit(200).lean(),
      BusinessProduct.find({ business: bizId, isArchived: false }).sort({ createdAt: -1 }).limit(200).lean(),
      BusinessInvoice.find({ business: bizId }).sort({ createdAt: -1 }).limit(200).lean(),
      BusinessPayment.find({ business: bizId }).sort({ createdAt: -1 }).limit(100).lean(),
      BusinessMember.find({ business: bizId }).populate('user', 'username nickname email avatar').sort({ role: 1, createdAt: 1 }).lean(),
      BusinessAnnouncement.find({ business: bizId }).sort({ createdAt: -1 }).limit(50).lean(),
      BusinessStory.find({ business: bizId }).sort({ createdAt: -1 }).limit(50).lean(),
      BusinessAuditLog.find({ business: bizId }).populate('actor', 'username nickname').sort({ createdAt: -1 }).limit(100).lean()
    ]);

    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const activeInvoices = invoices.filter((i) => i.status !== 'cancelled');
    const totalSales = activeInvoices.reduce((s, i) => s + Number(i.grandTotal || 0), 0);
    const todaySales = activeInvoices.filter((i) => new Date(i.invoiceDate || i.createdAt) >= startOfDay).reduce((s, i) => s + Number(i.grandTotal || 0), 0);
    const monthlySales = activeInvoices.filter((i) => new Date(i.invoiceDate || i.createdAt) >= startOfMonth).reduce((s, i) => s + Number(i.grandTotal || 0), 0);
    const outstanding = activeInvoices.reduce((s, i) => s + Number(i.balanceDue || 0), 0);
    const paidInvoices = activeInvoices.filter((i) => i.status === 'paid').length;
    const lowStockCount = products.filter((p) => Number(p.stock || 0) <= Number(p.minStockLevel || 0)).length;

    return res.json({
      success: true,
      business,
      summary: {
        totalSales,
        todaySales,
        monthlySales,
        outstanding,
        paidInvoices,
        totalInvoices: activeInvoices.length,
        lowStockCount,
        totalCustomers: customers.length,
        totalProducts: products.length,
        totalStaff: staff.length
      },
      customers,
      products,
      invoices,
      payments,
      staff,
      announcements,
      stories,
      logs
    });
  } catch (err) {
    console.error('[admin] getAdminBusinessFullDetails:', err);
    return res.status(500).json({ success: false, message: 'Failed to load full business details.' });
  }
};

module.exports = {
  getAdminBusinesses,
  getAdminBusinessFullDetails,
  updateAdminBusinessStatus,
  getBusinessAccessRequests,
  reviewBusinessAccessRequest
};
