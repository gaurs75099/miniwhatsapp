/**
 * @file In-memory socket presence tracker supporting multiple simultaneous tabs/devices per user.
 */
function createPresenceManager() {
  const onlineSockets = new Map(); // userId -> Set<socketId>

  /** Registers a socket for `userId`; returns true if the user just transitioned offline -> online. */
  function addSocket(userId, socketId) {
    const uid = String(userId);
    if (!onlineSockets.has(uid)) {
      onlineSockets.set(uid, new Set());
    }
    const set = onlineSockets.get(uid);
    const wasOffline = set.size === 0;
    set.add(socketId);
    return wasOffline;
  }

  /** Removes a socket on disconnect; returns true when the user's last active socket closes. */
  function removeSocket(userId, socketId) {
    const uid = String(userId);
    const set = onlineSockets.get(uid);
    if (!set) return false;
    set.delete(socketId);
    if (set.size === 0) {
      onlineSockets.delete(uid);
      return true;
    }
    return false;
  }

  /** Checks whether `userId` currently has at least one connected socket. */
  function isUserOnline(userId) {
    const set = onlineSockets.get(String(userId));
    return Boolean(set && set.size > 0);
  }

  return { addSocket, removeSocket, isUserOnline };
}

module.exports = { createPresenceManager };
