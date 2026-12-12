/**
 * @file Socket.IO client factory configured with JWT handshake auth and infinite auto-reconnect.
 */
import { io } from 'socket.io-client';

/** Creates an authenticated Socket.IO client instance connected via Vite/origin proxy. */
export function createSocket(token) {
  return io('/', {
    auth: { token },
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
  });
}
