/**
 * @file Mongoose schema for registered MiniWhatsApp users (identified by unique mobile number).
 */
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    phone: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, maxlength: 60 },
    about: {
      type: String,
      default: 'Hey there! I am using MiniWhatsApp.',
      maxlength: 140,
    },
    avatarColor: { type: String, required: true, default: '#00a884' },
    lastSeen: { type: Number, default: null },
    createdAt: { type: Number, required: true, default: () => Date.now() },
  },
  { versionKey: false }
);

module.exports = mongoose.model('User', userSchema);
