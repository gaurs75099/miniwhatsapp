/**
 * @file Tracks browser online/offline state and Socket.IO connectivity for the status banner.
 */
import { useState, useEffect } from 'react';

/** Returns `'connected' | 'reconnecting' | 'offline'` based on network and socket state. */
export function useConnectionStatus(socket) {
  const [connectionStatus, setConnectionStatus] = useState(() =>
    typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'connected'
  );

  useEffect(() => {
    const onOffline = () => setConnectionStatus('offline');
    const onOnline = () => {
      setConnectionStatus(socket && socket.connected ? 'connected' : 'reconnecting');
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [socket]);

  useEffect(() => {
    if (!socket) {
      setConnectionStatus(
        typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'connected'
      );
      return undefined;
    }

    const onConnect = () => setConnectionStatus('connected');
    const onDisconnect = () =>
      setConnectionStatus(navigator.onLine === false ? 'offline' : 'reconnecting');

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onDisconnect);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onDisconnect);
    };
  }, [socket]);

  return connectionStatus;
}
