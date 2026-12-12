/**
 * @file Central chat state hook: manages chat list, paginated message history, Socket.IO
 * real-time events, optimistic send with 10s ack timeout/retry, 5-min edit, and typing.
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import { apiRequest } from '../api/client';
import { createSocket } from '../api/socket';

/** Sorts chats by most recent message timestamp (tie-breaking on string ObjectId). */
export function sortChats(list) {
  return [...list].sort(
    (a, b) => (b.updatedAt - a.updatedAt) || String(b.id).localeCompare(String(a.id))
  );
}

/**
 * Provides all chat/message state and real-time actions for an authenticated user session.
 */
export function useChatStore({ user, token, onToast }) {
  const [chats, setChats] = useState([]);
  const [chatsError, setChatsError] = useState('');
  const [activeChatId, setActiveChatId] = useState(null);
  const [messagesByChat, setMessagesByChat] = useState({});
  const [messagesErrorByChat, setMessagesErrorByChat] = useState({});
  const [paginationByChat, setPaginationByChat] = useState({});
  const [loadingMessagesFor, setLoadingMessagesFor] = useState(null);
  const [typingByChat, setTypingByChat] = useState({});
  const [socketState, setSocketState] = useState(null);

  const socketRef = useRef(null);
  const activeChatIdRef = useRef(null);
  const messagesByChatRef = useRef({});
  activeChatIdRef.current = activeChatId;
  messagesByChatRef.current = messagesByChat;

  const loadChats = useCallback(async () => {
    try {
      const res = await apiRequest('/chats');
      setChats(sortChats(res.chats || []));
      setChatsError('');
    } catch (err) {
      const msg = err.message || 'Failed to load chats';
      setChatsError(msg);
      onToast(msg);
    }
  }, [onToast]);

  const loadMessages = useCallback(
    async (chatId) => {
      setLoadingMessagesFor(chatId);
      setMessagesErrorByChat((prev) => ({ ...prev, [chatId]: '' }));
      try {
        const res = await apiRequest(`/chats/${chatId}/messages?limit=30`);
        setMessagesByChat((prev) => ({ ...prev, [chatId]: res.messages || [] }));
        setPaginationByChat((prev) => ({
          ...prev,
          [chatId]: { hasMore: Boolean(res.hasMore), loadingOlder: false },
        }));
      } catch (err) {
        const msg = err.message || 'Failed to load messages';
        setMessagesErrorByChat((prev) => ({ ...prev, [chatId]: msg }));
        onToast(msg);
      } finally {
        setLoadingMessagesFor((curr) => (curr === chatId ? null : curr));
      }
    },
    [onToast]
  );

  const loadOlderMessages = useCallback(
    async (chatId) => {
      const oldest = (messagesByChatRef.current[chatId] || []).find((m) => m.id);
      if (!oldest) return;

      setPaginationByChat((prev) => ({
        ...prev,
        [chatId]: { ...(prev[chatId] || {}), loadingOlder: true },
      }));

      try {
        const res = await apiRequest(`/chats/${chatId}/messages?limit=30&beforeId=${oldest.id}`);
        const older = res.messages || [];
        setMessagesByChat((prev) => {
          const curr = prev[chatId] || [];
          const existingIds = new Set(curr.map((m) => m.id));
          return {
            ...prev,
            [chatId]: [...older.filter((m) => !existingIds.has(m.id)), ...curr],
          };
        });
        setPaginationByChat((prev) => ({
          ...prev,
          [chatId]: { hasMore: Boolean(res.hasMore), loadingOlder: false },
        }));
      } catch (err) {
        setPaginationByChat((prev) => ({
          ...prev,
          [chatId]: { ...(prev[chatId] || {}), loadingOlder: false },
        }));
        onToast(err.message || 'Failed to load older messages');
      }
    },
    [onToast]
  );

  const upsertChat = useCallback((chat) => {
    if (!chat) return;
    setChats((prev) => {
      const exists = prev.some((c) => c.id === chat.id);
      return sortChats(exists ? prev.map((c) => (c.id === chat.id ? chat : c)) : [chat, ...prev]);
    });
  }, []);

  const removeChat = useCallback((chatId) => {
    setChats((prev) => prev.filter((c) => c.id !== chatId));
    if (activeChatIdRef.current === chatId) setActiveChatId(null);
  }, []);

  // Socket connection & real-time chat/message/presence listeners
  useEffect(() => {
    if (!user || !token) {
      setChats([]);
      setChatsError('');
      setActiveChatId(null);
      setMessagesByChat({});
      setMessagesErrorByChat({});
      setPaginationByChat({});
      setTypingByChat({});
      setSocketState(null);
      return;
    }

    loadChats();
    const socket = createSocket(token);
    socketRef.current = socket;
    setSocketState(socket);

    socket.on('connect', () => {
      loadChats();
      if (activeChatIdRef.current) loadMessages(activeChatIdRef.current);
    });

    socket.on('chat:created', ({ chat }) => upsertChat(chat));
    socket.on('chat:updated', ({ chat }) => upsertChat(chat));
    socket.on('chat:removed', ({ chatId }) => removeChat(chatId));
    socket.on('chat:unread_reset', ({ chatId }) => {
      setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, unreadCount: 0 } : c)));
    });

    socket.on('message:new', ({ message }) => {
      if (!message) return;
      const cid = message.chatId;

      setMessagesByChat((prev) => {
        const existing = prev[cid] || [];
        if (existing.some((m) => m.id === message.id)) {
          return { ...prev, [cid]: existing.map((m) => (m.id === message.id ? message : m)) };
        }
        if (message.clientTempId && existing.some((m) => m.clientTempId === message.clientTempId)) {
          return {
            ...prev,
            [cid]: existing.map((m) => (m.clientTempId === message.clientTempId ? message : m)),
          };
        }
        return { ...prev, [cid]: [...existing, message] };
      });

      setChats((prev) => {
        if (!prev.some((c) => c.id === cid)) {
          loadChats();
          return prev;
        }
        const isViewing = activeChatIdRef.current === cid && document.visibilityState === 'visible';
        const isIncoming = message.type !== 'system' && message.senderId !== user.id;
        return sortChats(
          prev.map((c) =>
            c.id !== cid
              ? c
              : {
                  ...c,
                  lastMessage: message,
                  updatedAt: message.createdAt,
                  unreadCount: isIncoming && !isViewing ? (c.unreadCount || 0) + 1 : c.unreadCount,
                }
          )
        );
      });
    });

    socket.on('message:edited', ({ chatId, message }) => {
      if (!chatId || !message) return;
      setMessagesByChat((prev) => {
        const list = prev[chatId];
        return list ? { ...prev, [chatId]: list.map((m) => (m.id === message.id ? message : m)) } : prev;
      });
      setChats((prev) =>
        prev.map((c) =>
          c.id === chatId && c.lastMessage?.id === message.id ? { ...c, lastMessage: message } : c
        )
      );
    });

    socket.on('message:status_update', ({ chatId, updates }) => {
      if (!chatId || !Array.isArray(updates) || updates.length === 0) return;
      const map = new Map(updates.map((u) => [u.messageId, u]));
      setMessagesByChat((prev) => {
        const list = prev[chatId];
        if (!list) return prev;
        return {
          ...prev,
          [chatId]: list.map((m) => {
            const u = map.get(m.id);
            return u ? { ...m, status: u.status, receipts: u.receipts } : m;
          }),
        };
      });
      setChats((prev) =>
        prev.map((c) => {
          if (c.id !== chatId || !c.lastMessage) return c;
          const u = map.get(c.lastMessage.id);
          return u ? { ...c, lastMessage: { ...c.lastMessage, status: u.status, receipts: u.receipts } } : c;
        })
      );
    });

    socket.on('presence:update', ({ userId, isOnline, lastSeen }) => {
      setChats((prev) =>
        prev.map((chat) => ({
          ...chat,
          members: chat.members.map((m) => (m.id === userId ? { ...m, isOnline, lastSeen } : m)),
          peer: chat.peer?.id === userId ? { ...chat.peer, isOnline, lastSeen } : chat.peer,
        }))
      );
    });

    socket.on('typing:update', ({ chatId, typingUsers }) => {
      setTypingByChat((prev) => ({ ...prev, [chatId]: typingUsers || [] }));
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setSocketState(null);
    };
  }, [user?.id, token, loadChats, loadMessages, upsertChat, removeChat]);

  const selectChat = useCallback(
    (chatId) => {
      setActiveChatId(chatId);
      if (chatId) loadMessages(chatId);
    },
    [loadMessages]
  );

  const sendMessage = useCallback(
    (chatId, content, options = {}) => {
      if (!user) return;
      const isForwarded = Boolean(options.isForwarded);
      const clientTempId = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const isConnected = Boolean(socketRef.current && socketRef.current.connected);

      const optimisticMsg = {
        id: null,
        chatId,
        senderId: user.id,
        senderName: user.name,
        senderAvatarColor: user.avatarColor,
        type: 'text',
        content,
        isForwarded,
        editedAt: null,
        clientTempId,
        createdAt: Date.now(),
        status: 'sent',
        receipts: [],
        sendError: isConnected ? null : 'Not connected to server',
      };

      setMessagesByChat((prev) => ({
        ...prev,
        [chatId]: [...(prev[chatId] || []), optimisticMsg],
      }));

      if (!isConnected) {
        onToast('Not connected to server — message queued as failed');
        return;
      }

      // Wait up to 10s for server ack; mark bubble as failed so user can Retry or Dismiss
      let settled = false;
      const ackTimer = setTimeout(() => {
        if (settled) return;
        settled = true;
        setMessagesByChat((prev) => ({
          ...prev,
          [chatId]: (prev[chatId] || []).map((m) =>
            m.clientTempId === clientTempId && !m.id ? { ...m, sendError: 'Delivery timed out' } : m
          ),
        }));
        onToast('Message timed out — tap Retry on message');
      }, 10000);

      socketRef.current.emit('message:send', { chatId, content, clientTempId, isForwarded }, (ack) => {
        if (settled) return;
        settled = true;
        clearTimeout(ackTimer);

        if (ack && ack.ok && ack.message) {
          const realMsg = ack.message;
          setMessagesByChat((prev) => {
            const list = prev[chatId] || [];
            if (list.some((m) => m.id === realMsg.id)) {
              return { ...prev, [chatId]: list.filter((m) => m.clientTempId !== clientTempId || m.id === realMsg.id) };
            }
            return { ...prev, [chatId]: list.map((m) => (m.clientTempId === clientTempId ? realMsg : m)) };
          });
        } else {
          const errMsg = (ack && ack.error) || 'Failed to send message';
          setMessagesByChat((prev) => ({
            ...prev,
            [chatId]: (prev[chatId] || []).map((m) =>
              m.clientTempId === clientTempId ? { ...m, sendError: errMsg } : m
            ),
          }));
          onToast(errMsg);
        }
      });
    },
    [user, onToast]
  );

  const retryFailedMessage = useCallback(
    (chatId, clientTempId) => {
      const failed = (messagesByChatRef.current[chatId] || []).find((m) => m.clientTempId === clientTempId);
      if (!failed) return;
      setMessagesByChat((prev) => ({
        ...prev,
        [chatId]: (prev[chatId] || []).filter((m) => m.clientTempId !== clientTempId),
      }));
      sendMessage(chatId, failed.content, { isForwarded: failed.isForwarded });
    },
    [sendMessage]
  );

  const dismissFailedMessage = useCallback((chatId, clientTempId) => {
    setMessagesByChat((prev) => ({
      ...prev,
      [chatId]: (prev[chatId] || []).filter((m) => m.clientTempId !== clientTempId),
    }));
  }, []);

  const editMessage = useCallback(
    (messageId, content) =>
      new Promise((resolve) => {
        if (!socketRef.current) {
          onToast('Not connected to server');
          resolve(false);
          return;
        }
        socketRef.current.emit('message:edit', { messageId, content }, (ack) => {
          if (ack && ack.ok) {
            onToast('Message edited');
            resolve(true);
          } else {
            onToast((ack && ack.error) || 'Failed to edit message');
            resolve(false);
          }
        });
      }),
    [onToast]
  );

  const emitTypingStart = useCallback((chatId) => {
    socketRef.current?.emit('typing:start', { chatId });
  }, []);

  const emitTypingStop = useCallback((chatId) => {
    socketRef.current?.emit('typing:stop', { chatId });
  }, []);

  const markSeen = useCallback((chatId) => {
    if (!socketRef.current) return;
    socketRef.current.emit('chat:seen', { chatId });
    setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, unreadCount: 0 } : c)));
  }, []);

  const reconnectSocket = useCallback(() => {
    socketRef.current?.connect();
    loadChats();
  }, [loadChats]);

  return {
    socket: socketState,
    chats,
    chatsError,
    activeChatId,
    messagesByChat,
    messagesErrorByChat,
    paginationByChat,
    loadingMessagesFor,
    typingByChat,
    loadChats,
    loadMessages,
    loadOlderMessages,
    selectChat,
    setActiveChatId,
    sendMessage,
    retryFailedMessage,
    dismissFailedMessage,
    editMessage,
    emitTypingStart,
    emitTypingStop,
    markSeen,
    upsertChat,
    removeChat,
    reconnectSocket,
  };
}
