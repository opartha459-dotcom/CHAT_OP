const SystemConfig = require('../models/SystemConfig');
const VerificationCode = require('../models/VerificationCode');

const DEFAULT_AUTOMATION_CONFIG = {
  enabled: false,
  delaySeconds: 5,
  codeExpiryMinutes: 15,
  maxAutoCodesPerEmailPerDay: 3,
  maxAutoCodesPerIpPerHour: 5,
  cooldownSeconds: 60,
  allowedDomains: [],
  blockedDomains: ['tempmail.com', 'mailinator.com', '10minutemail.com', 'guerrillamail.com', 'yopmail.com'],
  requireValidUsername: true,
  minUsernameLength: 3,
  blockSuspiciousUserAgents: true,
  requireEmailPattern: true
};

const BOT_UA_REGEX = /(bot|crawler|spider|scrapy|curl|wget|python-requests|httpclient|axios|node-fetch|headless|phantomjs|selenium|puppeteer|playwright)/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

async function getVerificationAutomationConfig() {
  const cfg = await SystemConfig.findOne({ key: 'system_settings' })
    .select('verificationAutomation')
    .lean();
  return {
    ...DEFAULT_AUTOMATION_CONFIG,
    ...(cfg?.verificationAutomation || {})
  };
}

/**
 * Evaluates all admin-configured anti-bot and eligibility rules for auto-dispatching a code.
 */
async function evaluateVerificationRules({ email, username = '', ipAddress = '', userAgent = '', excludeId = null, config }) {
  const rules = config || (await getVerificationAutomationConfig());
  if (!rules.enabled) {
    return { allowed: false, reason: 'Automatic code dispatch is disabled by admin.' };
  }

  const cleanEmail = String(email || '').trim().toLowerCase();
  if (rules.requireEmailPattern && !EMAIL_REGEX.test(cleanEmail)) {
    return { allowed: false, reason: 'Invalid email format.' };
  }

  const domain = cleanEmail.split('@')[1] || '';
  const blocked = (rules.blockedDomains || []).map((d) => String(d).trim().toLowerCase()).filter(Boolean);
  if (domain && blocked.some((d) => domain === d || domain.endsWith(`.${d}`))) {
    return { allowed: false, reason: `Disposable/blocked email domain (${domain}).` };
  }

  const allowed = (rules.allowedDomains || []).map((d) => String(d).trim().toLowerCase()).filter(Boolean);
  if (allowed.length > 0 && !allowed.some((d) => domain === d || domain.endsWith(`.${d}`))) {
    return { allowed: false, reason: `Email domain (${domain}) is not in allowed domains list.` };
  }

  if (rules.requireValidUsername && username !== undefined && username !== null) {
    const minLen = Math.max(2, Number(rules.minUsernameLength) || 3);
    if (String(username).trim().length < minLen) {
      return { allowed: false, reason: `Username must be at least ${minLen} characters.` };
    }
  }

  if (rules.blockSuspiciousUserAgents) {
    const ua = String(userAgent || '').trim();
    if (!ua || ua.length < 10 || BOT_UA_REGEX.test(ua)) {
      return { allowed: false, reason: 'Suspicious or automated User-Agent detected (possible bot).' };
    }
  }

  const idFilter = excludeId ? { _id: { $ne: excludeId } } : {};
  const now = Date.now();

  // Cooldown check per email
  const cooldownSec = Math.max(0, Number(rules.cooldownSeconds) || 0);
  if (cooldownSec > 0) {
    const lastSent = await VerificationCode.findOne({
      email: cleanEmail,
      isAutoDispatched: true,
      ...idFilter
    })
      .sort({ sentAt: -1, createdAt: -1 })
      .select('sentAt createdAt')
      .lean();
    if (lastSent) {
      const lastTs = new Date(lastSent.sentAt || lastSent.createdAt).getTime();
      const elapsedSec = (now - lastTs) / 1000;
      if (elapsedSec < cooldownSec) {
        return {
          allowed: false,
          reason: `Cooldown active (${Math.ceil(cooldownSec - elapsedSec)}s remaining).`
        };
      }
    }
  }

  // Max per email per 24h
  const maxPerEmailDay = Math.max(1, Number(rules.maxAutoCodesPerEmailPerDay) || 3);
  const emailCount24h = await VerificationCode.countDocuments({
    email: cleanEmail,
    isAutoDispatched: true,
    createdAt: { $gte: new Date(now - 24 * 60 * 60 * 1000) },
    ...idFilter
  });
  if (emailCount24h >= maxPerEmailDay) {
    return { allowed: false, reason: `Daily auto-code limit reached for email (${maxPerEmailDay}/day).` };
  }

  // Max per IP per hour
  const maxPerIpHour = Math.max(1, Number(rules.maxAutoCodesPerIpPerHour) || 5);
  const cleanIp = String(ipAddress || '').trim();
  if (cleanIp) {
    const ipCount1h = await VerificationCode.countDocuments({
      ipAddress: cleanIp,
      isAutoDispatched: true,
      createdAt: { $gte: new Date(now - 60 * 60 * 1000) },
      ...idFilter
    });
    if (ipCount1h >= maxPerIpHour) {
      return { allowed: false, reason: `Hourly IP rate limit reached (${maxPerIpHour}/hr) — possible bot burst.` };
    }
  }

  return { allowed: true, reason: '' };
}

/**
 * Checks admin rules and automatically dispatches a verification code if allowed.
 * Otherwise leaves it pending with autoBlockedReason for manual admin review.
 */
async function maybeAutoDispatchVerificationCode({ codeRecord, user, otpCode, action = 'email_verification', ipAddress = '', userAgent = '', io = null }) {
  try {
    const rules = await getVerificationAutomationConfig();
    if (!rules.enabled) {
      return { autoDispatched: false, reason: 'disabled' };
    }

    const check = await evaluateVerificationRules({
      email: codeRecord.email,
      username: codeRecord.username || user?.username || '',
      ipAddress,
      userAgent,
      excludeId: codeRecord._id,
      config: rules
    });

    if (!check.allowed) {
      codeRecord.autoBlockedReason = check.reason;
      await codeRecord.save().catch(() => {});
      return { autoDispatched: false, reason: check.reason };
    }

    const expiryMins = Math.max(1, Math.min(1440, Number(rules.codeExpiryMinutes) || 15));
    const expiresAt = new Date(Date.now() + expiryMins * 60 * 1000);
    const delayMs = Math.max(0, Math.min(60, Number(rules.delaySeconds) || 0)) * 1000;

    const dispatchNow = async () => {
      try {
        await VerificationCode.findByIdAndUpdate(codeRecord._id, {
          $set: {
            status: 'sent',
            sentAt: new Date(),
            expiresAt,
            isAutoDispatched: true,
            autoBlockedReason: ''
          }
        });
        if (io) {
          const cleanEmail = String(codeRecord.email || '').trim().toLowerCase();
          const payload = {
            _id: codeRecord._id.toString(),
            code: otpCode,
            action,
            email: cleanEmail,
            username: codeRecord.username || user?.username || '',
            expiresAt,
            isAutoDispatched: true,
            message: 'Verification code automatically dispatched.'
          };
          io.to(`email:${cleanEmail}`).emit('auth:code_received', payload);
          if (user?._id) {
            io.to(`user:${user._id}`).emit('auth:code_received', payload);
            io.to(user._id.toString()).emit('auth:code_received', payload);
          }
          io.to('admin:room').emit('admin:verification_auto_sent', payload);
        }
      } catch (err) {
        console.warn('[VerificationAutomation] dispatch error:', err.message);
      }
    };

    if (delayMs > 0) {
      setTimeout(dispatchNow, delayMs);
    } else {
      await dispatchNow();
    }

    return { autoDispatched: true, delaySeconds: delayMs / 1000, expiresAt };
  } catch (err) {
    console.warn('[VerificationAutomation] error:', err.message);
    return { autoDispatched: false, reason: err.message };
  }
}

module.exports = {
  DEFAULT_AUTOMATION_CONFIG,
  getVerificationAutomationConfig,
  evaluateVerificationRules,
  maybeAutoDispatchVerificationCode
};
