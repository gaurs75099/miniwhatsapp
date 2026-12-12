/**
 * @file JWT signing, verification, and Express authentication guard middleware.
 */
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const { isValidObjectId, findUserById } = require('../repositories/userRepository');

/** Generates a 30-day JWT containing userId and normalized phone. */
function signToken(user) {
  return jwt.sign(
    { userId: String(user._id || user.id), phone: user.phone },
    config.JWT_SECRET,
    { expiresIn: '30d' }
  );
}

/** Verifies and decodes a JWT bearer token. */
function verifyToken(token) {
  return jwt.verify(token, config.JWT_SECRET);
}

/** Express middleware that validates Bearer JWT and attaches `req.user`. */
function createAuthMiddleware() {
  return async function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      return res.status(401).json({ error: 'Authentication required', code: 'UNAUTHORIZED' });
    }

    try {
      const payload = verifyToken(match[1]);
      if (!payload || !isValidObjectId(String(payload.userId))) {
        return res.status(401).json({ error: 'Invalid token payload', code: 'UNAUTHORIZED' });
      }
      const userDoc = await findUserById(payload.userId);
      if (!userDoc) {
        return res.status(401).json({ error: 'User not found', code: 'UNAUTHORIZED' });
      }
      req.user = { ...userDoc, id: String(userDoc._id) };
      return next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired token', code: 'UNAUTHORIZED' });
    }
  };
}

module.exports = {
  signToken,
  verifyToken,
  createAuthMiddleware,
};
