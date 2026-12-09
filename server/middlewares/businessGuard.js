const mongoose = require('mongoose');
const Business = require('../models/Business');
const BusinessMember = require('../models/BusinessMember');
const SystemConfig = require('../models/SystemConfig');

const requireBusinessFeature = (flagKey, label) => async (req, res, next) => {
  try {
    const config = await SystemConfig.findOne({ key: 'system_settings' }).select('featureFlags').lean();
    const flags = config?.featureFlags || {};
    if (flags.businessManagementEnabled === false) {
      return res.status(403).json({
        success: false,
        featureDisabled: true,
        message: 'Business Management is currently disabled by the administrator.'
      });
    }
    if (flagKey && flags[flagKey] === false) {
      return res.status(403).json({
        success: false,
        featureDisabled: true,
        message: `${label || flagKey} is currently disabled by the administrator.`
      });
    }
    req.systemFlags = flags;
    next();
  } catch (err) {
    next();
  }
};

const requireBusinessAccess = (permKey = null, { allowCustomerRead = false } = {}) => async (req, res, next) => {
  try {
    const businessId = req.params.businessId || req.params.id;
    if (!businessId || !mongoose.Types.ObjectId.isValid(businessId)) {
      return res.status(400).json({ success: false, message: 'Invalid Business ID.' });
    }

    const business = await Business.findById(businessId);
    if (!business || business.status === 'deleted') {
      return res.status(404).json({ success: false, message: 'Business Room not found.' });
    }

    if (['suspended', 'banned', 'rejected'].includes(business.status)) {
      return res.status(403).json({
        success: false,
        message: `This Business Room is ${business.status}${business.statusReason ? `: ${business.statusReason}` : '.'}`
      });
    }

    const myId = req.user._id.toString();
    const isOwner = business.owner.toString() === myId;

    if (isOwner) {
      req.business = business;
      req.businessRole = 'owner';
      req.businessPermissions = null; // owner has all permissions
      return next();
    }

    if (business.status !== 'active') {
      return res.status(403).json({ success: false, message: 'This Business Room is pending admin approval.' });
    }

    const member = await BusinessMember.findOne({
      business: business._id,
      user: req.user._id,
      status: 'active'
    }).lean();

    if (member) {
      if (permKey && !member.permissions?.[permKey]) {
        return res.status(403).json({
          success: false,
          message: `You do not have "${permKey}" permission in this business.`
        });
      }
      req.business = business;
      req.businessRole = 'staff';
      req.businessPermissions = member.permissions || {};
      return next();
    }

    if (allowCustomerRead) {
      const BusinessCustomer = require('../models/BusinessCustomer');
      const cust = await BusinessCustomer.findOne({
        business: business._id,
        linkedUser: req.user._id,
        membershipStatus: 'active'
      }).lean();
      if (cust) {
        req.business = business;
        req.businessRole = 'customer';
        req.businessCustomer = cust;
        return next();
      }
    }

    return res.status(403).json({ success: false, message: 'You do not have access to this Business Room.' });
  } catch (err) {
    console.error('[businessGuard]', err);
    return res.status(500).json({ success: false, message: 'Server error validating business access.' });
  }
};

module.exports = {
  requireBusinessFeature,
  requireBusinessAccess
};
