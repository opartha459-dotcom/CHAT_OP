const env = require('../config/env');

/**
 * 404 fallback handler for unknown API routes.
 */
const notFoundHandler = (req, res) => {
  res.status(404).json({
    success: false,
    code: 'NOT_FOUND',
    message: 'API endpoint not found.',
    path: req.originalUrl
  });
};

/**
 * Centralized Express error-handling middleware.
 * Normalizes Mongoose, JWT, Multer, CORS, and operational AppError responses.
 */
const errorHandler = (err, req, res, _next) => {
  if (!env.isProduction || (err.statusCode || 500) >= 500) {
    console.error('[SERVER ERROR]', err.stack || err.message || err);
  }

  // CORS origin rejection
  if (err.message === 'Not allowed by CORS' || err.message === 'Invalid origin') {
    return res.status(403).json({
      success: false,
      code: 'CORS_DENIED',
      message: 'Origin not allowed.'
    });
  }

  // Mongoose invalid ObjectId
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      code: 'INVALID_ID',
      message: `Invalid identifier for field "${err.path}".`
    });
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors || {}).map((e) => e.message);
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: messages[0] || 'Validation failed.',
      details: messages
    });
  }

  // MongoDB duplicate key
  if (err.code === 11000) {
    const dupField = Object.keys(err.keyPattern || {})[0] || 'field';
    return res.status(409).json({
      success: false,
      code: 'DUPLICATE_KEY',
      message: `A record with this ${dupField} already exists.`
    });
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    return res.status(401).json({
      success: false,
      code: err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
      message: err.name === 'TokenExpiredError' ? 'Session expired. Please sign in again.' : 'Invalid authentication token.'
    });
  }

  // Multer upload errors
  if (err.name === 'MulterError') {
    return res.status(400).json({
      success: false,
      code: err.code || 'UPLOAD_ERROR',
      message: err.code === 'LIMIT_FILE_SIZE' ? 'File exceeds the maximum allowed size.' : err.message
    });
  }

  const statusCode = err.statusCode || err.status || 500;
  return res.status(statusCode).json({
    success: false,
    code: err.code || (statusCode >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR'),
    message:
      statusCode >= 500 && env.isProduction
        ? 'Internal server error occurred.'
        : err.message || 'Internal server error occurred.',
    ...(err.details ? { details: err.details } : {})
  });
};

module.exports = { notFoundHandler, errorHandler };
