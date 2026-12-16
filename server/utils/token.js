const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'pulsechat_super_secret_jwt_key_2026';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

const generateToken = (payload) => {
  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN
  });
};

const verifyToken = (token) => {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (error) {
    return null;
  }
};

function getCookieOptions(res) {
  const req = res?.req;
  const isHttps = req
    ? Boolean(req.secure || req.headers?.['x-forwarded-proto'] === 'https')
    : process.env.NODE_ENV === 'production';

  const origin = req?.headers?.origin || '';
  const host = req?.headers?.host || '';
  const isCrossSite = Boolean(origin && host && !origin.includes(host));

  const opts = {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps && (isCrossSite || process.env.NODE_ENV === 'production') ? 'none' : 'lax',
    path: '/'
  };
  if (process.env.COOKIE_DOMAIN) {
    opts.domain = process.env.COOKIE_DOMAIN;
  }
  return opts;
}

const setTokenCookie = (res, token) => {
  res.cookie('token', token, {
    ...getCookieOptions(res),
    maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
  });
};

const clearTokenCookie = (res) => {
  res.clearCookie('token', getCookieOptions(res));
};

module.exports = {
  generateToken,
  verifyToken,
  setTokenCookie,
  clearTokenCookie,
  JWT_SECRET
};
