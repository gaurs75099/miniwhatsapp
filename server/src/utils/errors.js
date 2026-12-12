/**
 * @file Centralized API error classes, async route wrapper, and Express error-handling middleware.
 */

/** Operational error carrying HTTP status code, machine-readable code, and optional metadata. */
class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', extra = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.extra = extra;
  }
}

/** Wraps an async Express controller so rejected promises forward to errorHandler. */
function asyncHandler(fn) {
  return function wrappedHandler(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/** Catch-all 404 handler for unmatched `/api/*` endpoints. */
function notFoundHandler(req, res) {
  res.status(404).json({
    error: `Route ${req.method} ${req.originalUrl} not found.`,
    code: 'NOT_FOUND',
  });
}

/** Global Express error handler mapping JSON, Mongoose, and AppError failures to clean JSON responses. */
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON request body.', code: 'INVALID_JSON' });
  }
  if (err && err.name === 'CastError') {
    return res.status(400).json({ error: 'Invalid resource ID format.', code: 'INVALID_ID' });
  }
  if (err && err.name === 'ValidationError') {
    return res.status(400).json({ error: err.message || 'Validation failed.', code: 'VALIDATION_ERROR' });
  }
  if (err && err.code === 11000) {
    return res.status(409).json({ error: 'Conflict with existing data.', code: 'CONFLICT' });
  }
  if (
    err &&
    (err.name === 'MongoNetworkError' ||
      err.name === 'MongoServerSelectionError' ||
      err.name === 'MongooseServerSelectionError')
  ) {
    return res.status(503).json({
      error: 'Database is currently unavailable. Please try again shortly.',
      code: 'SERVICE_UNAVAILABLE',
    });
  }
  if (err && err.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'CV file is too large (max 5 MB).', code: 'FILE_TOO_LARGE' });
    }
    return res.status(400).json({ error: err.message || 'File upload failed.', code: 'UPLOAD_ERROR' });
  }
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      ...(err.extra || {}),
    });
  }

  console.error('Unhandled API error:', err);
  return res.status(500).json({
    error: 'Something went wrong on the server. Please try again.',
    code: 'INTERNAL_ERROR',
  });
}

module.exports = {
  AppError,
  asyncHandler,
  notFoundHandler,
  errorHandler,
};
