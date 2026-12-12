/**
 * @file Mongoose schema for chat messages (`text` or `system` activity) and per-recipient delivery/seen receipts.
 */
const mongoose = require('mongoose');

const receiptSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    deliveredAt: { type: Number, default: null },
    seenAt: { type: Number, default: null },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    chatId: { type: mongoose.Schema.Types.ObjectId, ref: 'Chat', required: true },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ['text', 'system'], default: 'text' },
    content: { type: String, required: true },
    isForwarded: { type: Boolean, default: false },
    editedAt: { type: Number, default: null },
    clientTempId: { type: String, default: null },
    createdAt: { type: Number, required: true, default: () => Date.now() },
    receipts: { type: [receiptSchema], default: [] },
  },
  { versionKey: false }
);

messageSchema.index({ chatId: 1, createdAt: -1, _id: -1 });
messageSchema.index({ 'receipts.userId': 1, 'receipts.deliveredAt': 1 });
messageSchema.index({ chatId: 1, 'receipts.userId': 1, 'receipts.seenAt': 1 });

module.exports = mongoose.model('Message', messageSchema);
