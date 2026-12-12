/**
 * @file Active call state manager for 1-on-1 and group WebRTC audio/video calls.
 * Tracks per-chat call sessions, participant socket states, and logs call history on end.
 */
const Chat = require('../models/Chat');
const { insertSystemMessage } = require('../repositories/messageRepository');

/** Formats elapsed call duration as `MM:SS` for chat activity logs. */
function formatCallDuration(seconds) {
  const s = Math.max(1, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/** Converts internal call Map state into a JSON-serializable payload for clients. */
function serializeCall(call) {
  if (!call) return null;
  return {
    callId: call.callId,
    chatId: call.chatId,
    chatType: call.chatType,
    chatName: call.chatName,
    mediaType: call.mediaType,
    initiatorId: call.initiatorId,
    initiatorName: call.initiatorName,
    startedAt: call.startedAt,
    connectedAt: call.connectedAt,
    participants: Array.from(call.participants.values()),
  };
}

function createCallManager(io) {
  const activeCalls = new Map(); // chatId -> callState

  function getActiveCallsForChats(chatIds) {
    const list = [];
    for (const cid of chatIds) {
      const c = activeCalls.get(String(cid));
      if (c) list.push(serializeCall(c));
    }
    return list;
  }

  function getCall(chatId) {
    return activeCalls.get(String(chatId)) || null;
  }

  /**
   * Removes a participant from a call, notifies remaining peers, and ends the call
   * (writing a system activity log) when empty or when a 1-on-1 call terminates.
   */
  async function leaveCall(chatId, uid, sockId, reason = 'ended') {
    const cid = String(chatId);
    const call = activeCalls.get(cid);
    if (!call || !call.participants.has(sockId)) return;

    call.participants.delete(sockId);
    for (const p of call.participants.values()) {
      io.to(p.socketId).emit('call:participant_left', { chatId: cid, userId: uid, socketId: sockId });
    }

    const shouldEndDirect =
      call.chatType === 'direct' &&
      (call.participants.size === 0 ||
        call.connectedAt !== null ||
        uid === call.initiatorId ||
        reason === 'rejected');

    if (call.participants.size === 0 || shouldEndDirect) {
      activeCalls.delete(cid);
      const label = call.mediaType === 'video' ? 'Video' : 'Audio';
      const logText =
        reason === 'rejected'
          ? `Declined ${call.mediaType} call`
          : !call.connectedAt
          ? `Missed ${call.mediaType} call`
          : `${label} call ended · ${formatCallDuration((Date.now() - call.connectedAt) / 1000)}`;

      const sysMsg = await insertSystemMessage(cid, call.initiatorId, logText);
      const chatDoc = await Chat.findById(cid).select('members').lean();
      for (const m of chatDoc?.members || []) {
        const mid = String(m.userId);
        io.to(`user:${mid}`).emit('call:ended', { chatId: cid, reason });
        if (sysMsg) io.to(`user:${mid}`).emit('message:new', { message: sysMsg });
      }
    } else {
      io.to(`chat:${cid}`).emit('call:state', { chatId: cid, call: serializeCall(call) });
    }
  }

  /** Cleans up any active call participation when a socket disconnects unexpectedly. */
  async function leaveAllForSocket(userId, socketId) {
    for (const [cid, call] of Array.from(activeCalls.entries())) {
      if (call.participants.has(socketId)) {
        await leaveCall(cid, userId, socketId, 'ended');
      }
    }
  }

  return {
    activeCalls,
    getCall,
    getActiveCallsForChats,
    serializeCall,
    leaveCall,
    leaveAllForSocket,
  };
}

module.exports = { createCallManager };
