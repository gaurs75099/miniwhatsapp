/**
 * @file Centralized environment configuration for the MiniWhatsApp backend.
 * Loads .env variables and exposes defaults for ports, JWT, OTP/edit windows, MongoDB, and optional LLM APIs.
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

module.exports = {
  PORT: Number(process.env.PORT) || 5000,
  JWT_SECRET: process.env.JWT_SECRET || 'miniwhatsapp-dev-secret-change-in-prod',
  CLIENT_ORIGIN: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  OTP_TTL_MS: 5 * 60 * 1000, // OTP validity window (5 minutes)
  EDIT_WINDOW_MS: 5 * 60 * 1000, // Max age for editing a sent message (5 minutes)
  IS_DEV: process.env.NODE_ENV !== 'production',
  MONGODB_URI: process.env.MONGODB_URI || '',
  MONGO_DATA_DIR: path.join(__dirname, '..', '..', 'data', 'mongodb'),
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  GEMINI_MODEL: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
  OPENAI_API_KEY: process.env.OPENAI_API_KEY || '',
  OPENAI_MODEL: process.env.OPENAI_MODEL || 'gpt-4o-mini',
};
