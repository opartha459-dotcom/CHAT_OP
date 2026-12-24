const OnboardingField = require('../models/OnboardingField');
const UserOnboarding = require('../models/UserOnboarding');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { evaluateUserOnboarding, isEmptyValue } = require('../middlewares/onboardingGuard');

const DEFAULT_FIELDS = [
  { key: 'business_name', label: 'Business Name', description: 'Your official trade or shop name', placeholder: 'e.g. Sharma Electronics', fieldType: 'text', step: 1, displayOrder: 1, required: false },
  { key: 'business_category', label: 'Business Category', description: 'Industry or business type', fieldType: 'dropdown', options: ['Retail Shop', 'Wholesale Business', 'Grocery Store', 'Electronics Shop', 'Pharmacy', 'Service Provider', 'Other'], step: 1, displayOrder: 2, required: false },
  { key: 'business_phone', label: 'Business Phone', description: 'Customer support / billing phone number', placeholder: '+91 9876543210', fieldType: 'phone', step: 1, displayOrder: 3, required: false },
  { key: 'business_email', label: 'Business Email', description: 'Email for invoices and notices', placeholder: 'billing@business.com', fieldType: 'email', step: 1, displayOrder: 4, required: false },
  { key: 'business_address', label: 'Business Address', description: 'Full registered street address', placeholder: '123 Market Road, City, State', fieldType: 'text', step: 2, displayOrder: 5, required: false },
  { key: 'gstin', label: 'GSTIN (If Applicable)', description: '15-character Goods & Services Tax ID', placeholder: '27ABCDE1234F1Z5', fieldType: 'text', step: 2, displayOrder: 6, required: false },
  { key: 'currency', label: 'Default Currency', fieldType: 'dropdown', options: ['INR (₹)', 'USD ($)', 'EUR (€)', 'GBP (£)'], defaultValue: 'INR (₹)', step: 2, displayOrder: 7, required: false },
  { key: 'timezone', label: 'Time Zone', fieldType: 'dropdown', options: ['Asia/Kolkata (IST)', 'UTC', 'America/New_York', 'Europe/London'], defaultValue: 'Asia/Kolkata (IST)', step: 2, displayOrder: 8, required: false }
];

const ensureDefaultOnboardingFields = async () => {
  const count = await OnboardingField.countDocuments();
  if (count === 0) {
    await OnboardingField.insertMany(DEFAULT_FIELDS).catch(() => {});
  }
};

// GET /api/onboarding/me
const getMyOnboarding = async (req, res) => {
  try {
    await ensureDefaultOnboardingFields();
    const state = await evaluateUserOnboarding(req.user, {
      businessType: req.query.businessType || ''
    });
    return res.json({ success: true, ...state });
  } catch (err) {
    console.error('[onboarding] getMyOnboarding:', err);
    return res.status(500).json({ success: false, message: 'Failed to load onboarding.' });
  }
};

// PUT /api/onboarding/me
const saveMyOnboarding = async (req, res) => {
  try {
    await ensureDefaultOnboardingFields();
    const { values: incomingValues = {}, lastSavedStep, finalize = false } = req.body;
    let record = await UserOnboarding.findOne({ user: req.user._id });
    if (!record) {
      record = new UserOnboarding({ user: req.user._id, values: {}, userOverrides: [] });
    }

    const existingValues = record.values && typeof record.values === 'object' ? { ...record.values } : {};
    const mergedValues = { ...existingValues, ...(incomingValues && typeof incomingValues === 'object' ? incomingValues : {}) };

    // Validate submitted values against active field definitions
    const currentState = await evaluateUserOnboarding(req.user);
    for (const f of currentState.fields) {
      const val = mergedValues[f.key];
      if (!isEmptyValue(val, f.fieldType)) {
        if (f.fieldType === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(val).trim())) {
          return res.status(400).json({ success: false, message: `Invalid email format for "${f.label}".` });
        }
        if (f.fieldType === 'number' && Number.isNaN(Number(val))) {
          return res.status(400).json({ success: false, message: `"${f.label}" must be a valid number.` });
        }
        if (f.validation?.minLength && String(val).trim().length < f.validation.minLength) {
          return res.status(400).json({ success: false, message: `"${f.label}" must be at least ${f.validation.minLength} characters.` });
        }
        if (f.validation?.pattern) {
          try {
            const rx = new RegExp(f.validation.pattern);
            if (!rx.test(String(val).trim())) {
              return res.status(400).json({ success: false, message: `"${f.label}" does not match the required format.` });
            }
          } catch {}
        }
      }
      // If field was rejected by admin and user updated it, reset status to 'submitted'
      const ov = record.userOverrides?.find((o) => o.fieldKey === f.key);
      if (ov && !isEmptyValue(val, f.fieldType) && (ov.status === 'pending' || ov.status === 'rejected')) {
        ov.status = 'submitted';
      }
    }

    record.values = mergedValues;
    if (lastSavedStep) record.lastSavedStep = Number(lastSavedStep) || 1;
    record.auditLogs.push({
      actor: req.user._id,
      action: finalize ? 'complete_onboarding' : 'save_progress',
      details: `Updated ${Object.keys(incomingValues || {}).length} field(s)`
    });
    record.markModified('values');
    record.markModified('userOverrides');
    await record.save();

    const nextState = await evaluateUserOnboarding(req.user);
    if (!nextState.isLocked && finalize) {
      record.isCompleted = true;
      record.completedAt = new Date();
      await record.save();
    }
    require('../utils/adminNotify').notifyAdminPanels(req.app.get('io'), { area: 'onboarding', message: `Onboarding updated by @${req.user.username || 'user'}` });

    return res.json({
      success: true,
      ...nextState,
      message: nextState.isLocked
        ? 'Progress saved. Please complete all required fields.'
        : 'Onboarding information saved successfully.'
    });
  } catch (err) {
    console.error('[onboarding] saveMyOnboarding:', err);
    return res.status(500).json({ success: false, message: 'Failed to save onboarding information.' });
  }
};

// ───────────── ADMIN ENDPOINTS ─────────────

// GET /api/onboarding/admin/fields
const getAdminOnboardingFields = async (req, res) => {
  try {
    await ensureDefaultOnboardingFields();
    const fields = await OnboardingField.find({}).sort({ step: 1, displayOrder: 1, createdAt: 1 }).lean();
    return res.json({ success: true, fields });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load onboarding fields.' });
  }
};

// POST /api/onboarding/admin/fields
const createAdminOnboardingField = async (req, res) => {
  try {
    const { key, label, description, placeholder, fieldType, options, defaultValue, validation, displayOrder, step, enabled, visible, required, applicableBusinessTypes, applicableModules, applicableRoles, applicableUsers } = req.body;
    if (!key || !label) {
      return res.status(400).json({ success: false, message: 'Field key and label are required.' });
    }
    const cleanKey = String(key).trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const exists = await OnboardingField.findOne({ key: cleanKey });
    if (exists) {
      return res.status(400).json({ success: false, message: 'A field with this key already exists.' });
    }

    const field = await OnboardingField.create({
      key: cleanKey,
      label: String(label).trim(),
      description: String(description || '').trim(),
      placeholder: String(placeholder || '').trim(),
      fieldType: fieldType || 'text',
      options: Array.isArray(options) ? options.map((o) => String(o).trim()).filter(Boolean) : [],
      defaultValue: defaultValue ?? '',
      validation: validation || {},
      displayOrder: Number(displayOrder) || 0,
      step: Math.max(1, Number(step) || 1),
      enabled: enabled !== false,
      visible: visible !== false,
      required: Boolean(required),
      applicableBusinessTypes: Array.isArray(applicableBusinessTypes) ? applicableBusinessTypes : [],
      applicableModules: Array.isArray(applicableModules) ? applicableModules : [],
      applicableRoles: Array.isArray(applicableRoles) ? applicableRoles : [],
      applicableUsers: Array.isArray(applicableUsers) ? applicableUsers : [],
      createdBy: req.user._id
    });

    await AuditLog.create({
      admin: req.user._id,
      action: 'create_onboarding_field',
      details: `Created onboarding field "${field.label}" (${field.key})`,
      ipAddress: req.ip
    }).catch(() => {});

    return res.status(201).json({ success: true, field });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to create onboarding field.' });
  }
};

// PUT /api/onboarding/admin/fields/:id
const updateAdminOnboardingField = async (req, res) => {
  try {
    const field = await OnboardingField.findById(req.params.id);
    if (!field) return res.status(404).json({ success: false, message: 'Onboarding field not found.' });

    const updatable = ['label', 'description', 'placeholder', 'fieldType', 'options', 'defaultValue', 'validation', 'displayOrder', 'step', 'enabled', 'visible', 'required', 'applicableBusinessTypes', 'applicableModules', 'applicableRoles', 'applicableUsers'];
    for (const k of updatable) {
      if (req.body[k] !== undefined) field[k] = req.body[k];
    }
    await field.save();

    const io = req.app.get('io');
    if (io) io.emit('onboarding:updated', { fieldKey: field.key });

    return res.json({ success: true, field });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to update onboarding field.' });
  }
};

// DELETE /api/onboarding/admin/fields/:id
const deleteAdminOnboardingField = async (req, res) => {
  try {
    const field = await OnboardingField.findByIdAndDelete(req.params.id);
    if (!field) return res.status(404).json({ success: false, message: 'Field not found.' });
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to delete field.' });
  }
};

// GET /api/onboarding/admin/users/:userId
const getAdminUserOnboarding = async (req, res) => {
  try {
    await ensureDefaultOnboardingFields();
    const targetUser = await User.findById(req.params.userId).select('_id username nickname email phone role avatar registrationBusinessName').lean();
    if (!targetUser) return res.status(404).json({ success: false, message: 'User not found.' });
    const state = await evaluateUserOnboarding(targetUser);
    return res.json({ success: true, user: targetUser, ...state });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load user onboarding.' });
  }
};

// PUT /api/onboarding/admin/users/:userId/override
const setAdminUserOnboardingOverride = async (req, res) => {
  try {
    const { fieldKey, enabled, visible, required, deadline, adminNote, status } = req.body;
    if (!fieldKey) return res.status(400).json({ success: false, message: 'fieldKey is required.' });
    const cleanKey = String(fieldKey).trim().toLowerCase();

    let record = await UserOnboarding.findOne({ user: req.params.userId });
    if (!record) {
      record = new UserOnboarding({ user: req.params.userId, values: {}, userOverrides: [] });
    }

    const idx = record.userOverrides.findIndex((o) => o.fieldKey === cleanKey);
    const nextOv = {
      fieldKey: cleanKey,
      enabled: enabled === undefined ? (idx >= 0 ? record.userOverrides[idx].enabled : null) : enabled,
      visible: visible === undefined ? (idx >= 0 ? record.userOverrides[idx].visible : null) : visible,
      required: required === undefined ? (idx >= 0 ? record.userOverrides[idx].required : null) : required,
      deadline: deadline ? new Date(deadline) : (idx >= 0 ? record.userOverrides[idx].deadline : null),
      status: status || (idx >= 0 ? record.userOverrides[idx].status : 'pending'),
      adminNote: adminNote !== undefined ? String(adminNote).trim() : (idx >= 0 ? record.userOverrides[idx].adminNote : '')
    };

    if (idx >= 0) record.userOverrides[idx] = nextOv;
    else record.userOverrides.push(nextOv);

    record.auditLogs.push({
      actor: req.user._id,
      action: 'admin_override',
      details: `Updated requirement for ${cleanKey}: required=${nextOv.required}, status=${nextOv.status}`
    });
    record.markModified('userOverrides');
    await record.save();

    const io = req.app.get('io');
    if (io) {
      io.to(`user:${req.params.userId}`).emit('onboarding:updated', { fieldKey: cleanKey });
    }

    const targetUser = await User.findById(req.params.userId).select('_id role').lean();
    const state = targetUser ? await evaluateUserOnboarding(targetUser) : {};
    return res.json({ success: true, ...state });
  } catch (err) {
    console.error('[onboarding] setAdminUserOnboardingOverride:', err);
    return res.status(500).json({ success: false, message: 'Failed to update user requirement.' });
  }
};

module.exports = {
  getMyOnboarding,
  saveMyOnboarding,
  getAdminOnboardingFields,
  createAdminOnboardingField,
  updateAdminOnboardingField,
  deleteAdminOnboardingField,
  getAdminUserOnboarding,
  setAdminUserOnboardingOverride
};
