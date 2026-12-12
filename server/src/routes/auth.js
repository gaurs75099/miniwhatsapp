/**
 * @file Route definitions for `/api/auth` (OTP login, session check, profile update).
 */
const express = require('express');
const { createAuthController } = require('../controllers/authController');

function createAuthRouter(requireAuth, isUserOnline) {
  const router = express.Router();
  const controller = createAuthController(isUserOnline);

  router.post('/request-otp', controller.requestOtp);
  router.post('/verify-otp', controller.verifyOtp);
  router.get('/me', requireAuth, controller.getMe);
  router.patch('/profile', requireAuth, controller.updateProfile);

  return router;
}

module.exports = { createAuthRouter };
