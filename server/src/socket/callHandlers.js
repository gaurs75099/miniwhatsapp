/**
 * @file Socket.IO WebRTC signaling handlers for starting, joining, rejecting, and relaying 1-on-1 & group calls.
 */
const User = require('../models/User');
const Chat = require('../models/Chat');
const { isValidObjectId } = require('../repositories/userRepository');
const { isChatMember } = require('../repositories/chatRepository');

/** Registers call lifecycle & WebRTC SDP/ICE relay events for an authenticated socket. */
function registerCallHandlers(io, socket, callManager) {
  const userId = socket.user.id;
  const userName = socket.user.name;

  socket.on('call:start', async (payload, ack) => {
    try {
      const chatId = payload && payload.chatId ? String(payload.chatId) : '';
      const mediaType = payload && payload.mediaType === 'audio' ? 'audio' : payload && payload.mediaType === 'video' ? 'video' : null;
      if (!isValidObjectId(chatId) || !mediaType) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Invalid chat or media type.', code: 'INVALID_INPUT' });
        return;
      }

      const chatDoc = await Chat.findOne({ _id: chatId, 'members.userId': userId }).lean();
      if (!chatDoc) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Not a member of this chat.', code: 'FORBIDDEN' });
        return;
      }

      const existing = callManager.getCall(chatId);
      if (existing) {
        if (typeof ack === 'function') ack({ ok: true, call: callManager.serializeCall(existing), alreadyActive: true });
        return;
      }

      const userDoc = await User.findById(userId).select('_id name avatarColor').lean();
      if (!userDoc) {
        if (typeof ack === 'function') ack({ ok: false, error: 'User not found.', code: 'NOT_FOUND' });
        return;
      }

      const now = Date.now();
      const call = {
        callId: `call-${chatId}-${now}`,
        chatId,
        chatType: chatDoc.type,
        chatName: chatDoc.type === 'group' ? chatDoc.name : userDoc.name,
        mediaType,
        initiatorId: userId,
        initiatorName: userDoc.name,
        startedAt: now,
        connectedAt: null,
        participants: new Map(),
      };

      call.participants.set(socket.id, {
        userId,
        socketId: socket.id,
        name: userDoc.name,
        avatarColor: userDoc.avatarColor,
        audioEnabled: true,
        videoEnabled: mediaType === 'video',
        joinedAt: now,
      });

      callManager.activeCalls.set(chatId, call);
      const serialized = callManager.serializeCall(call);

      for (const m of chatDoc.members || []) {
        const mid = String(m.userId);
        if (mid !== userId) {
          io.to(`user:${mid}`).emit('call:incoming', {
            call: serialized,
            caller: { id: userId, name: userDoc.name, avatarColor: userDoc.avatarColor },
          });
        }
      }

      io.to(`chat:${chatId}`).emit('call:state', { chatId, call: serialized });
      if (typeof ack === 'function') ack({ ok: true, call: serialized, alreadyActive: false });
    } catch (err) {
      console.error('call:start error:', err);
      if (typeof ack === 'function') ack({ ok: false, error: 'Failed to start call.', code: 'INTERNAL_ERROR' });
    }
  });

  socket.on('call:join', async (payload, ack) => {
    try {
      const chatId = payload && payload.chatId ? String(payload.chatId) : '';
      if (!isValidObjectId(chatId) || !(await isChatMember(chatId, userId))) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Not a member of this chat.', code: 'FORBIDDEN' });
        return;
      }

      const call = callManager.getCall(chatId);
      if (!call) {
        if (typeof ack === 'function') ack({ ok: false, error: 'No active call in this chat.', code: 'CALL_NOT_FOUND' });
        return;
      }

      const userDoc = await User.findById(userId).select('_id name avatarColor').lean();
      if (!userDoc) {
        if (typeof ack === 'function') ack({ ok: false, error: 'User not found.', code: 'NOT_FOUND' });
        return;
      }

      // Remove stale socket entry if this user rejoins from a refreshed connection
      for (const [sid, p] of call.participants.entries()) {
        if (p.userId === userId && sid !== socket.id) {
          call.participants.delete(sid);
          for (const other of call.participants.values()) {
            io.to(other.socketId).emit('call:participant_left', { chatId, userId, socketId: sid });
          }
        }
      }

      const existingParticipants = Array.from(call.participants.values()).filter((p) => p.socketId !== socket.id);
      const newParticipant = {
        userId,
        socketId: socket.id,
        name: userDoc.name,
        avatarColor: userDoc.avatarColor,
        audioEnabled: true,
        videoEnabled: call.mediaType === 'video',
        joinedAt: Date.now(),
      };

      call.participants.set(socket.id, newParticipant);
      if (!call.connectedAt && call.participants.size >= 2) call.connectedAt = Date.now();

      for (const p of existingParticipants) {
        io.to(p.socketId).emit('call:participant_joined', { chatId, participant: newParticipant });
      }

      const serialized = callManager.serializeCall(call);
      io.to(`chat:${chatId}`).emit('call:state', { chatId, call: serialized });
      if (typeof ack === 'function') ack({ ok: true, call: serialized, existingParticipants });
    } catch (err) {
      console.error('call:join error:', err);
      if (typeof ack === 'function') ack({ ok: false, error: 'Failed to join call.', code: 'INTERNAL_ERROR' });
    }
  });

  socket.on('call:reject', async (payload) => {
    try {
      const chatId = payload && payload.chatId ? String(payload.chatId) : '';
      if (!isValidObjectId(chatId) || !(await isChatMember(chatId, userId))) return;
      const call = callManager.getCall(chatId);
      if (!call) return;

      if (call.chatType === 'direct' && call.participants.size <= 1) {
        for (const p of call.participants.values()) {
          io.to(p.socketId).emit('call:rejected', { chatId, byUserId: userId, byName: userName });
        }
        const initiatorEntry = Array.from(call.participants.values())[0];
        if (initiatorEntry) {
          await callManager.leaveCall(chatId, initiatorEntry.userId, initiatorEntry.socketId, 'rejected');
        }
      }
    } catch (err) {
      console.error('call:reject error:', err);
    }
  });

  socket.on('call:signal', (payload) => {
    try {
      const chatId = payload && payload.chatId ? String(payload.chatId) : '';
      const targetSocketId = payload && payload.targetSocketId;
      const data = payload && payload.data;
      if (!isValidObjectId(chatId) || !targetSocketId || !data) return;

      const call = callManager.getCall(chatId);
      if (!call || !call.participants.has(socket.id) || !call.participants.has(targetSocketId)) return;

      const sender = call.participants.get(socket.id);
      io.to(targetSocketId).emit('call:signal', {
        chatId,
        fromUserId: userId,
        fromSocketId: socket.id,
        fromName: sender ? sender.name : userName,
        fromAvatarColor: sender ? sender.avatarColor : '#00a884',
        data,
      });
    } catch (err) {
      console.error('call:signal error:', err);
    }
  });

  socket.on('call:media_state', (payload) => {
    try {
      const chatId = payload && payload.chatId ? String(payload.chatId) : '';
      if (!isValidObjectId(chatId)) return;
      const call = callManager.getCall(chatId);
      if (!call || !call.participants.has(socket.id)) return;

      const participant = call.participants.get(socket.id);
      if (typeof (payload && payload.audioEnabled) === 'boolean') participant.audioEnabled = payload.audioEnabled;
      if (typeof (payload && payload.videoEnabled) === 'boolean') participant.videoEnabled = payload.videoEnabled;

      for (const p of call.participants.values()) {
        if (p.socketId !== socket.id) {
          io.to(p.socketId).emit('call:media_state', {
            chatId,
            socketId: socket.id,
            userId,
            audioEnabled: participant.audioEnabled,
            videoEnabled: participant.videoEnabled,
          });
        }
      }
      io.to(`chat:${chatId}`).emit('call:state', { chatId, call: callManager.serializeCall(call) });
    } catch (err) {
      console.error('call:media_state error:', err);
    }
  });

  socket.on('call:leave', async (payload, ack) => {
    try {
      const chatId = payload && payload.chatId ? String(payload.chatId) : '';
      if (isValidObjectId(chatId)) await callManager.leaveCall(chatId, userId, socket.id, 'ended');
      if (typeof ack === 'function') ack({ ok: true });
    } catch (err) {
      console.error('call:leave error:', err);
      if (typeof ack === 'function') ack({ ok: false, error: 'Failed to leave call.' });
    }
  });
}

module.exports = { registerCallHandlers };
