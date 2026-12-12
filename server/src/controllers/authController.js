/**
 * @file Thin Express HTTP controllers for `/api/auth` endpoints.
 */
const authService = require('../services/authService');
const { formatUser } = require('../repositories/userRepository');
const { asyncHandler } = require('../utils/errors');

function createAuthController(isUserOnline) {
  return {
    requestOtp: asyncHandler(async (req, res) => {
      const result = await authService.requestOtp(req.body && req.body.phone);
      res.json(result);
    }),

    verifyOtp: asyncHandler(async (req, res) => {
      const result = await authService.verifyOtp(req.body || {}, isUserOnline);
      res.json(result);
    }),

    getMe: (req, res) => {
      res.json({ user: formatUser(req.user, isUserOnline) });
    },

    updateProfile: asyncHandler(async (req, res) => {
      const user = await authService.updateProfile(req.user, req.body || {}, isUserOnline);
      res.json({ user });
    }),
  };
}

module.exports = { createAuthController };
