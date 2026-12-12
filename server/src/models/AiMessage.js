/**
 * @file Mongoose schema storing per-user ChatGPT-style MiniAI conversation history.
 */
const mongoose = require('mongoose');

const aiMessageSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true },
    engine: {
      type: String,
      enum: ['gemini', 'openai', 'local-ml', 'web-search', 'cv-prep', 'interview-qa', null],
      default: null,
    },
    intent: { type: String, default: null },
    confidence: { type: Number, default: null },
    createdAt: { type: Number, required: true, default: () => Date.now() },
  },
  { versionKey: false }
);

aiMessageSchema.index({ userId: 1, createdAt: 1, _id: 1 });

module.exports = mongoose.model('AiMessage', aiMessageSchema);
