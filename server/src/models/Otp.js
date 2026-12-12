/**
 * @file Mongoose schema for short-lived 6-digit login OTPs with retry attempt tracking.
 */
const mongoose = require('mongoose');

const otpSchema = new mongoose.Schema(
  {
    phone: { type: String, required: true, unique: true, index: true },
    code: { type: String, required: true },
    expiresAt: { type: Number, required: true },
    attempts: { type: Number, required: true, default: 0 },
  },
  { versionKey: false }
);

module.exports = mongoose.model('Otp', otpSchema);
