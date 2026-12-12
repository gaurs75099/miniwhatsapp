/**
 * @file Socket.IO event handlers for messaging, 5-minute editing, delivery/seen receipts, and typing.
 */
const mongoose = require('mongoose');
const config = require('../config/env');
const User = require('../models/User');
const Chat = require('../models/Chat');
const Message = require('../models/Message');
const { isValidObjectId } = require('../repositories/userRepository');
const { getHydratedMessageById, getMessageStatusUpdates } = require('../repositories/messageRepository');
const { isChatMember } = require('../repositories/chatRepository');

/** Groups status updates by chatId and emits `message:status_update` to each chat room. */
function emitStatusUpdatesByChat(io, updates) {
  if (!updates || updates.length === 0) return;
  const byChat = new Map();
  for (const u of updates) {
    if (!byChat.has(u.chatId)) byChat.set(u.chatId, []);
    byChat.get(u.chatId).push({
      messageId: u.messageId,
      status: u.status,
      receipts: u.receipts,
    });
  }
  for (const [chatId, chatUpdates] of byChat.entries()) {
    io.to(`chat:${chatId}`).emit('message:status_update', { chatId, updates: chatUpdates });
  }
}

/**
 * Marks all undelivered receipts for `userId` as delivered when they reconnect,
 * updating senders' ticks from single grey (`sent`) to double grey (`delivered`).
 */
async function sweepPendingDeliveries(io, userId) {
  const uidObj = new mongoose.Types.ObjectId(userId);
  const pendingDocs = await Message.find({
    receipts: { $elemMatch: { userId: uidObj, deliveredAt: null } },
  })
    .select('_id')
    .lean();

  if (pendingDocs.length === 0) return;
  const now = Date.now();
  const affectedIds = pendingDocs.map((d) => d._id);
  await Message.updateMany(
    { _id: { $in: affectedIds } },
    { $set: { 'receipts.$[r].deliveredAt': now } },
    { arrayFilters: [{ 'r.userId': uidObj, 'r.deliveredAt': null }] }
  );
  const updates = await getMessageStatusUpdates(affectedIds.map(String));
  emitStatusUpdatesByChat(io, updates);
}

/** Registers real-time message, edit, receipt, and typing listeners on an authenticated socket. */
function registerMessageHandlers(io, socket, { isUserOnline, typingManager }) {
  const userId = socket.user.id;
  const userName = socket.user.name;

  socket.on('message:send', async (payload, ack) => {
    try {
      const chatId = payload && payload.chatId ? String(payload.chatId) : '';
      const content = typeof (payload && payload.content) === 'string' ? payload.content.trim() : '';
      const clientTempId = typeof (payload && payload.clientTempId) === 'string' ? payload.clientTempId : null;
      const isForwarded = Boolean(payload && payload.isForwarded);

      if (!isValidObjectId(chatId) || !content) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Invalid chat or empty message.', code: 'INVALID_INPUT' });
        return;
      }

      const chatDoc = await Chat.findOne({ _id: chatId, 'members.userId': userId }).select('members').lean();
      if (!chatDoc) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Not a member of this chat.', code: 'FORBIDDEN' });
        return;
      }

      const now = Date.now();
      const receipts = (chatDoc.members || [])
        .filter((m) => String(m.userId) !== userId)
        .map((m) => ({
          userId: m.userId,
          deliveredAt: isUserOnline(String(m.userId)) ? now : null,
          seenAt: null,
        }));

      const msgDoc = await Message.create({
        chatId,
        senderId: userId,
        type: 'text',
        content,
        isForwarded,
        clientTempId,
        createdAt: now,
        receipts,
      });

      await Chat.updateOne({ _id: chatId }, { $set: { updatedAt: now } });
      typingManager.clearTyping(chatId, userId);

      const hydrated = await getHydratedMessageById(msgDoc._id);
      for (const m of chatDoc.members || []) {
        io.to(`user:${String(m.userId)}`).emit('message:new', { message: hydrated });
      }
      if (typeof ack === 'function') ack({ ok: true, message: hydrated });
    } catch (err) {
      console.error('message:send error:', err);
      if (typeof ack === 'function') ack({ ok: false, error: 'Failed to send message.', code: 'INTERNAL_ERROR' });
    }
  });

  socket.on('message:edit', async (payload, ack) => {
    try {
      const messageId = payload && payload.messageId ? String(payload.messageId) : '';
      const content = typeof (payload && payload.content) === 'string' ? payload.content.trim() : '';

      if (!isValidObjectId(messageId) || !content) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Message ID and non-empty content are required.', code: 'INVALID_INPUT' });
        return;
      }
      if (content.length > 4000) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Message is too long (max 4000 characters).', code: 'MESSAGE_TOO_LONG' });
        return;
      }

      const msgDoc = await Message.findById(messageId).lean();
      if (!msgDoc) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Message not found.', code: 'NOT_FOUND' });
        return;
      }
      if (msgDoc.type !== 'text' || String(msgDoc.senderId) !== userId) {
        if (typeof ack === 'function') ack({ ok: false, error: 'You can only edit your own text messages.', code: 'FORBIDDEN' });
        return;
      }

      const chatId = String(msgDoc.chatId);
      const chatDoc = await Chat.findOne({ _id: chatId, 'members.userId': userId }).select('members').lean();
      if (!chatDoc) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Not a member of this chat.', code: 'FORBIDDEN' });
        return;
      }

      const now = Date.now();
      if (now - Number(msgDoc.createdAt) > config.EDIT_WINDOW_MS) {
        if (typeof ack === 'function') {
          ack({ ok: false, error: 'Messages can only be edited within 5 minutes of sending.', code: 'EDIT_WINDOW_EXPIRED' });
        }
        return;
      }

      await Message.updateOne({ _id: messageId }, { $set: { content, editedAt: now } });
      const updated = await getHydratedMessageById(messageId);
      for (const m of chatDoc.members || []) {
        io.to(`user:${String(m.userId)}`).emit('message:edited', { chatId, message: updated });
      }
      if (typeof ack === 'function') ack({ ok: true, message: updated });
    } catch (err) {
      console.error('message:edit error:', err);
      if (typeof ack === 'function') ack({ ok: false, error: 'Failed to edit message.', code: 'INTERNAL_ERROR' });
    }
  });

  socket.on('message:delivered', async (payload) => {
    try {
      const rawIds = Array.isArray(payload && payload.messageIds) ? payload.messageIds : [];
      const ids = [...new Set(rawIds.map(String).filter(isValidObjectId))];
      if (ids.length === 0) return;

      const uidObj = new mongoose.Types.ObjectId(userId);
      const pendingDocs = await Message.find({
        _id: { $in: ids },
        receipts: { $elemMatch: { userId: uidObj, deliveredAt: null } },
      }).select('_id').lean();
      if (pendingDocs.length === 0) return;

      const now = Date.now();
      const affectedIds = pendingDocs.map((d) => d._id);
      await Message.updateMany(
        { _id: { $in: affectedIds } },
        { $set: { 'receipts.$[r].deliveredAt': now } },
        { arrayFilters: [{ 'r.userId': uidObj, 'r.deliveredAt': null }] }
      );
      emitStatusUpdatesByChat(io, await getMessageStatusUpdates(affectedIds.map(String)));
    } catch (err) {
      console.error('message:delivered error:', err);
    }
  });

  socket.on('chat:seen', async (payload) => {
    try {
      const chatId = payload && payload.chatId ? String(payload.chatId) : '';
      if (!isValidObjectId(chatId) || !(await isChatMember(chatId, userId))) return;

      const uidObj = new mongoose.Types.ObjectId(userId);
      const unseenDocs = await Message.find({
        chatId,
        receipts: { $elemMatch: { userId: uidObj, seenAt: null } },
      }).select('_id').lean();

      if (unseenDocs.length > 0) {
        const now = Date.now();
        const msgIds = unseenDocs.map((d) => d._id);
        // Two-step update: preserve original deliveredAt if already set, then stamp seenAt
        await Message.updateMany(
          { _id: { $in: msgIds } },
          { $set: { 'receipts.$[r].deliveredAt': now } },
          { arrayFilters: [{ 'r.userId': uidObj, 'r.deliveredAt': null }] }
        );
        // Two-step update: preserve original deliveredAt if already set, then stamp seenAt
        await Message.updateMany(
          { _id: { $in: msgIds } },
          { $set: { 'receipts.$[r].seenAt': now } },
          { arrayFilters: [{ 'r.userId': uidObj, 'r.seenAt': null }] }
        );
        emitStatusUpdatesByChat(io, await getMessageStatusUpdates(msgIds.map(String)));
      }
      io.to(`user:${userId}`).emit('chat:unread_reset', { chatId });
    } catch (err) {
      console.error('chat:seen error:', err);
    }
  });

  socket.on('typing:start', async (payload) => {
    try {
      const chatId = payload && payload.chatId ? String(payload.chatId) : '';
      if (!isValidObjectId(chatId) || !(await isChatMember(chatId, userId))) return;
      const latestUser = await User.findById(userId).select('name').lean();
      typingManager.setTyping(chatId, userId, latestUser ? latestUser.name : userName);
    } catch (err) {
      console.error('typing:start error:', err);
    }
  });

  socket.on('typing:stop', (payload) => {
    const chatId = payload && payload.chatId ? String(payload.chatId) : '';
    if (isValidObjectId(chatId)) typingManager.clearTyping(chatId, userId);
  });
}

module.exports = {
  sweepPendingDeliveries,
  registerMessageHandlers,
};
