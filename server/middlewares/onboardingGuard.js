const OnboardingField = require('../models/OnboardingField');
const UserOnboarding = require('../models/UserOnboarding');

const isEmptyValue = (val, fieldType) => {
  if (val === undefined || val === null) return true;
  if (fieldType === 'checkbox') return val !== true;
  if (fieldType === 'multiselect') return !Array.isArray(val) || val.length === 0;
  if (typeof val === 'string') return val.trim() === '';
  return false;
};

const evaluateUserOnboarding = async (user, { businessType = '' } = {}) => {
  if (!user?._id) {
    return {
      fields: [],
      values: {},
      missingMandatoryFields: [],
      isLocked: false,
      isCompleted: true,
      lastSavedStep: 1
    };
  }

  const [allFields, record] = await Promise.all([
    OnboardingField.find({}).sort({ step: 1, displayOrder: 1, createdAt: 1 }).lean(),
    UserOnboarding.findOne({ user: user._id }).lean()
  ]);

  const values = record?.values && typeof record.values === 'object' ? record.values : {};
  const overrideMap = new Map(
    (record?.userOverrides || []).map((ov) => [String(ov.fieldKey).toLowerCase(), ov])
  );
  const uidStr = user._id.toString();
  const roleStr = user.role || 'user';

  const applicableFields = [];
  const missingMandatoryFields = [];

  for (const f of allFields) {
    const ov = overrideMap.get(f.key);

    // Check user targeting
    if (Array.isArray(f.applicableUsers) && f.applicableUsers.length > 0) {
      const targeted = f.applicableUsers.some((u) => u.toString() === uidStr);
      if (!targeted && !ov) continue;
    }
    if (Array.isArray(f.applicableRoles) && f.applicableRoles.length > 0 && !f.applicableRoles.includes(roleStr) && !ov) {
      continue;
    }
    if (businessType && Array.isArray(f.applicableBusinessTypes) && f.applicableBusinessTypes.length > 0 && !f.applicableBusinessTypes.includes(businessType)) {
      continue;
    }

    const effectiveEnabled = ov && typeof ov.enabled === 'boolean' ? ov.enabled : f.enabled !== false;
    const effectiveVisible = ov && typeof ov.visible === 'boolean' ? ov.visible : f.visible !== false;
    const effectiveRequired = ov && typeof ov.required === 'boolean' ? ov.required : Boolean(f.required);

    if (!effectiveEnabled) continue;

    const mergedField = {
      ...f,
      enabled: effectiveEnabled,
      visible: effectiveVisible,
      required: effectiveRequired,
      deadline: ov?.deadline || null,
      reviewStatus: ov?.status || 'pending',
      adminNote: ov?.adminNote || '',
      value: values[f.key] !== undefined ? values[f.key] : f.defaultValue
    };

    if (effectiveVisible) {
      applicableFields.push(mergedField);
    }

    const rejectedByAdmin = ov?.status === 'rejected';
    if (effectiveRequired && (isEmptyValue(values[f.key], f.fieldType) || rejectedByAdmin)) {
      missingMandatoryFields.push(mergedField);
    }
  }

  const isLocked = user.role !== 'admin' && missingMandatoryFields.length > 0;
  return {
    fields: applicableFields,
    values,
    missingMandatoryFields,
    isLocked,
    isCompleted: !isLocked && applicableFields.length > 0 ? Boolean(record?.isCompleted || missingMandatoryFields.length === 0) : true,
    lastSavedStep: record?.lastSavedStep || 1,
    auditLogs: record?.auditLogs || []
  };
};

const requireCompletedOnboarding = async (req, res, next) => {
  try {
    if (!req.user || req.user.role === 'admin') return next();
    const state = await evaluateUserOnboarding(req.user);
    if (state.isLocked) {
      return res.status(403).json({
        success: false,
        onboardingRequired: true,
        message: 'Mandatory onboarding information is required before accessing this feature.',
        missingFields: state.missingMandatoryFields.map((f) => ({
          key: f.key,
          label: f.label,
          fieldType: f.fieldType,
          adminNote: f.adminNote || ''
        }))
      });
    }
    next();
  } catch (err) {
    next();
  }
};

module.exports = {
  evaluateUserOnboarding,
  requireCompletedOnboarding,
  isEmptyValue
};
