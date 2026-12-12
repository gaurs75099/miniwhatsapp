/**
 * @file Mongoose schema for 1-on-1 (`direct`) and multi-user (`group`) chat rooms.
 * `directKey` (`minUserId:maxUserId`, sparse unique) prevents duplicate 1-on-1 chats.
 */
const mongoose = require('mongoose');

const chatMemberSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ['admin', 'member'], default: 'member' },
    joinedAt: { type: Number, required: true, default: () => Date.now() },
  },
  { _id: false }
);

const chatSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['direct', 'group'], required: true },
    name: { type: String, default: null, maxlength: 80 },
    description: { type: String, default: '', maxlength: 200 },
    avatarColor: { type: String, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    directKey: { type: String, unique: true, sparse: true },
    members: { type: [chatMemberSchema], default: [] },
    createdAt: { type: Number, required: true, default: () => Date.now() },
    updatedAt: { type: Number, required: true, default: () => Date.now() },
  },
  { versionKey: false }
);

chatSchema.index({ 'members.userId': 1, updatedAt: -1 });

module.exports = mongoose.model('Chat', chatSchema);
