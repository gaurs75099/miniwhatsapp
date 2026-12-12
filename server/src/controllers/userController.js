/**
 * @file Express HTTP controller for searching/listing registered users (`/api/users`).
 */
const User = require('../models/User');
const { formatUser } = require('../repositories/userRepository');
const { asyncHandler } = require('../utils/errors');

/** Escapes special regex characters so user search queries cannot cause ReDoS or invalid regex errors. */
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function createUserController(isUserOnline) {
  return {
    listUsers: asyncHandler(async (req, res) => {
      const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const filter = { _id: { $ne: req.user.id } };

      if (query) {
        const regex = new RegExp(escapeRegex(query), 'i');
        filter.$or = [{ name: regex }, { phone: regex }];
      }

      const docs = await User.find(filter)
        .collation({ locale: 'en', strength: 2 })
        .sort({ name: 1 })
        .lean();

      res.json({ users: docs.map((u) => formatUser(u, isUserOnline)) });
    }),
  };
}

module.exports = { createUserController };
