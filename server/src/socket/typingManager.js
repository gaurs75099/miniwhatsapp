/**
 * @file Ephemeral typing-indicator state manager with a 4-second auto-expiry safety timer.
 */
function createTypingManager(io) {
  const typingByChat = new Map(); // chatId -> Map<userId, { name, timeout }>

  function getTypingUsersList(chatId) {
    const chatMap = typingByChat.get(String(chatId));
    if (!chatMap) return [];
    return Array.from(chatMap.entries()).map(([id, info]) => ({ id, name: info.name }));
  }

  function emitTypingUpdate(chatId) {
    const cid = String(chatId);
    io.to(`chat:${cid}`).emit('typing:update', {
      chatId: cid,
      typingUsers: getTypingUsersList(cid),
    });
  }

  /** Clears a user's typing state in `chatId` and broadcasts the updated typing list. */
  function clearTyping(chatId, userId) {
    const cid = String(chatId);
    const uid = String(userId);
    const chatMap = typingByChat.get(cid);
    if (!chatMap) return false;

    const entry = chatMap.get(uid);
    if (!entry) return false;

    clearTimeout(entry.timeout);
    chatMap.delete(uid);
    if (chatMap.size === 0) typingByChat.delete(cid);
    emitTypingUpdate(cid);
    return true;
  }

  /** Marks `userId` as typing in `chatId` and resets the 4s fallback auto-clear timer. */
  function setTyping(chatId, userId, userName) {
    const cid = String(chatId);
    const uid = String(userId);
    if (!typingByChat.has(cid)) typingByChat.set(cid, new Map());

    const chatMap = typingByChat.get(cid);
    const existing = chatMap.get(uid);
    if (existing) clearTimeout(existing.timeout);

    const timeout = setTimeout(() => clearTyping(cid, uid), 4000);
    chatMap.set(uid, { name: userName, timeout });
    emitTypingUpdate(cid);
  }

  /** Clears typing state across all chats when a user disconnects. */
  function clearAllForUser(userId) {
    for (const cid of Array.from(typingByChat.keys())) {
      clearTyping(cid, userId);
    }
  }

  return { setTyping, clearTyping, clearAllForUser };
}

module.exports = { createTypingManager };
