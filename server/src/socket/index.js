/**
 * @file Socket.IO server entry point: authenticates sockets via JWT, wires message & call
 * handlers synchronously, and hydrates rooms & pending deliveries on connect.
 */
const User = require('../models/User');
const { isValidObjectId, findUserById } = require('../repositories/userRepository');
const { getUserChatIds } = require('../repositories/chatRepository');
const { verifyToken } = require('../middleware/auth');
const { createPresenceManager } = require('./presenceManager');
const { createTypingManager } = require('./typingManager');
const { createCallManager } = require('./callManager');
const { sweepPendingDeliveries, registerMessageHandlers } = require('./messageHandlers');
const { registerCallHandlers } = require('./callHandlers');

/** Configures Socket.IO authentication, presence, typing, messaging, and call signaling. */
function setupSocket(io) {
  const presenceManager = createPresenceManager();
  const typingManager = createTypingManager(io);
  const callManager = createCallManager(io);

  io.use(async (socket, next) => {
    const token = socket.handshake && socket.handshake.auth && socket.handshake.auth.token;
    if (!token) return next(new Error('Authentication required'));

    try {
      const payload = verifyToken(token);
      if (!payload || !isValidObjectId(String(payload.userId))) {
        return next(new Error('Invalid token'));
      }
      const user = await findUserById(payload.userId, '_id name phone');
      if (!user) return next(new Error('User not found'));

      socket.user = { id: String(user._id), name: user.name, phone: user.phone };
      return next();
    } catch {
      return next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.user.id;
    const wasOffline = presenceManager.addSocket(userId, socket.id);

    socket.join(`user:${userId}`);
    if (wasOffline) {
      io.emit('presence:update', { userId, isOnline: true, lastSeen: null });
    }

    // Register all event handlers synchronously before any async DB calls
    registerMessageHandlers(io, socket, {
      isUserOnline: presenceManager.isUserOnline,
      typingManager,
    });
    registerCallHandlers(io, socket, callManager);

    socket.on('disconnect', async () => {
      try {
        await callManager.leaveAllForSocket(userId, socket.id);
        const isNowOffline = presenceManager.removeSocket(userId, socket.id);
        if (isNowOffline) {
          typingManager.clearAllForUser(userId);
          const lastSeen = Date.now();
          await User.updateOne({ _id: userId }, { $set: { lastSeen } });
          io.emit('presence:update', { userId, isOnline: false, lastSeen });
        }
      } catch (err) {
        console.error('Socket disconnect cleanup error:', err);
      }
    });

    // Hydrate chat rooms, active calls, and pending delivery receipts asynchronously
    (async () => {
      try {
        const chatIds = await getUserChatIds(userId);
        for (const cid of chatIds) socket.join(`chat:${cid}`);

        const ongoingCalls = callManager.getActiveCallsForChats(chatIds);
        if (ongoingCalls.length > 0) socket.emit('call:active_list', { calls: ongoingCalls });

        await sweepPendingDeliveries(io, userId);
      } catch (err) {
        console.error('Socket connection hydration error:', err);
      }
    })();
  });

  return { isUserOnline: presenceManager.isUserOnline };
}

module.exports = { setupSocket };
