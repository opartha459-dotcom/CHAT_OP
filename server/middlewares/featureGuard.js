// server/middlewares/featureGuard.js
// Reusable middleware to enforce feature flags from SystemConfig.
const SystemConfig = require('../models/SystemConfig');

/**
 * Returns Express middleware that blocks requests when the given feature flag is false.
 * @param {string} flagKey - Key inside SystemConfig.featureFlags
 * @param {string} [label]  - Human-readable feature name shown in the error message
 */
const enforceFeatureFlag = (flagKey, label) => async (req, res, next) => {
  try {
    const config = await SystemConfig.findOne({ key: 'system_settings' }).select('featureFlags').lean();
    const flags = config?.featureFlags || {};
    if (flags[flagKey] === false) {
      const name = label || flagKey;
      return res.status(403).json({
        success: false,
        message: `${name} is currently disabled by the administrator.`,
        featureDisabled: true,
        flagKey
      });
    }
    next();
  } catch (err) {
    console.error('[featureGuard] Error checking flag:', flagKey, err.message);
    // Fail open — do not block on DB errors to avoid taking the app down
    next();
  }
};

module.exports = { enforceFeatureFlag };
