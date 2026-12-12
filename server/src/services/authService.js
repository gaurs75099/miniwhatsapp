/**
 * @file Authentication business logic: OTP generation/verification, new user signup, and profile updates.
 */
const crypto = require('crypto');
const config = require('../config/env');
const User = require('../models/User');
const Otp = require('../models/Otp');
const { formatUser } = require('../repositories/userRepository');
const { normalizePhone, pickAvatarColor } = require('../utils/phone');
const { signToken } = require('../middleware/auth');
const { AppError } = require('../utils/errors');

/** Generates and stores a 6-digit OTP (5m TTL) for a normalized mobile number. */
async function requestOtp(rawPhone) {
  const phone = normalizePhone(rawPhone);
  if (!phone) {
    throw new AppError(
      'Please enter a valid 10-digit or international mobile number.',
      400,
      'INVALID_PHONE'
    );
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const expiresAt = Date.now() + config.OTP_TTL_MS;

  await Otp.findOneAndUpdate(
    { phone },
    { $set: { phone, code, expiresAt, attempts: 0 } },
    { upsert: true, returnDocument: 'after' }
  );

  console.log(`[OTP] ${phone} -> ${code} (expires in ${Math.round(config.OTP_TTL_MS / 1000)}s)`);

  const existingUser = await User.findOne({ phone }).select('_id name').lean();
  const response = {
    success: true,
    phone,
    isExistingUser: Boolean(existingUser),
    expiresInSeconds: Math.round(config.OTP_TTL_MS / 1000),
  };

  if (config.IS_DEV) response.devOtp = code;
  return response;
}

/** Verifies the 6-digit OTP, creates new user if needed, and returns a signed JWT + user profile. */
async function verifyOtp({ phone: rawPhone, otp: rawOtp, name: rawNameInput }, isUserOnline) {
  const phone = normalizePhone(rawPhone);
  const otp = String(rawOtp || '').trim();
  const rawName = typeof rawNameInput === 'string' ? rawNameInput.trim() : '';

  if (!phone) throw new AppError('Invalid mobile number.', 400, 'INVALID_PHONE');
  if (!/^\d{6}$/.test(otp)) throw new AppError('Please enter the 6-digit OTP.', 400, 'INVALID_OTP');

  const otpDoc = await Otp.findOne({ phone });
  if (!otpDoc) {
    throw new AppError('No OTP requested for this number. Please request a new OTP.', 400, 'OTP_NOT_FOUND');
  }
  if (Date.now() > Number(otpDoc.expiresAt)) {
    await Otp.deleteOne({ phone });
    throw new AppError('OTP has expired. Please request a new OTP.', 400, 'OTP_EXPIRED');
  }
  if (Number(otpDoc.attempts) >= 5) {
    throw new AppError('Too many invalid attempts. Please request a new OTP.', 400, 'OTP_MAX_ATTEMPTS');
  }
  if (otpDoc.code !== otp) {
    await Otp.updateOne({ phone }, { $inc: { attempts: 1 } });
    throw new AppError('Invalid OTP. Please check and try again.', 400, 'OTP_MISMATCH');
  }

  let userDoc = await User.findOne({ phone }).lean();
  if (!userDoc) {
    if (!rawName) {
      throw new AppError('Display name is required for new accounts.', 400, 'NAME_REQUIRED', {
        needsName: true,
      });
    }
    const now = Date.now();
    const created = await User.create({
      phone,
      name: rawName.slice(0, 60),
      avatarColor: pickAvatarColor(phone + rawName),
      lastSeen: now,
      createdAt: now,
    });
    userDoc = created.toObject();
  }

  await Otp.deleteOne({ phone });
  return {
    token: signToken(userDoc),
    user: formatUser(userDoc, isUserOnline),
  };
}

/** Updates the authenticated user's display name and about status. */
async function updateProfile(user, { name, about }, isUserOnline) {
  const rawName = typeof name === 'string' ? name.trim() : null;
  const rawAbout = typeof about === 'string' ? about.trim() : null;

  const nextName = rawName !== null && rawName.length > 0 ? rawName.slice(0, 60) : user.name;
  const nextAbout = rawAbout !== null ? rawAbout.slice(0, 140) : user.about;

  const updated = await User.findByIdAndUpdate(
    user.id,
    { $set: { name: nextName, about: nextAbout } },
    { returnDocument: 'after' }
  ).lean();

  return formatUser(updated, isUserOnline);
}

module.exports = {
  requestOtp,
  verifyOtp,
  updateProfile,
};
