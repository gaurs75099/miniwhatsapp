/**
 * @file Active conversation view orchestrating lazy older-message loading, scroll preservation,
 * automatic `chat:seen` triggers, typing indicators, 5-min edit mode, and call join banner.
 */
import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';
import ChatEmptyState from './ChatEmptyState';
import ChatHeader from './ChatHeader';
import MessageBubble from './MessageBubble';
import MessageComposer from './MessageComposer';
import { formatDateDivider, isSameDay } from '../../utils/format';

export default function ChatWindow({
  chat,
  messages,
  loadingMessages,
  messagesError,
  onRetryLoadMessages,
  hasMoreMessages,
  loadingOlderMessages,
  onLoadOlderMessages,
  currentUser,
  typingUsers,
  onSendMessage,
  onRetryFailedMessage,
  onDismissFailedMessage,
  onEditMessage,
  onEmitTypingStart,
  onEmitTypingStop,
  onMarkSeen,
  onOpenInfo,
  onBackMobile,
  onOpenMessageInfo,
  onCopyMessage,
  onOpenForward,
  onStartCall,
  ongoingCall,
  isInThisCall,
  onJoinOngoingCall,
}) {
  const [text, setText] = useState('');
  const [openMenuKey, setOpenMenuKey] = useState(null);
  const [editingMsg, setEditingMsg] = useState(null);

  const messagesContainerRef = useRef(null);
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);
  const lastTypingEmitRef = useRef(0);
  const stopTypingTimerRef = useRef(null);
  const isTypingRef = useRef(false);
  const prevChatIdRef = useRef(null);
  const prevLastMsgKeyRef = useRef(null);
  const olderSnapshotRef = useRef(null);

  const otherTypingUsers = (typingUsers || []).filter((u) => u.id !== currentUser.id);
  const lastMsg = messages.length > 0 ? messages[messages.length - 1] : null;
  const lastMsgKey = lastMsg ? lastMsg.id || lastMsg.clientTempId : null;

  // Preserve scroll position when prepending older history; scroll to bottom on chat switch or new message
  useLayoutEffect(() => {
    const container = messagesContainerRef.current;
    if (!container || !chat) return;

    if (prevChatIdRef.current !== chat.id) {
      prevChatIdRef.current = chat.id;
      prevLastMsgKeyRef.current = lastMsgKey;
      olderSnapshotRef.current = null;
      container.scrollTop = container.scrollHeight;
      return;
    }

    if (olderSnapshotRef.current && messages.length > olderSnapshotRef.current.prevCount) {
      container.scrollTop = container.scrollHeight - olderSnapshotRef.current.prevScrollHeight;
      olderSnapshotRef.current = null;
      return;
    }

    if (lastMsgKey && lastMsgKey !== prevLastMsgKeyRef.current) {
      prevLastMsgKeyRef.current = lastMsgKey;
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chat?.id, messages.length, lastMsgKey]);

  // Emit `chat:seen` when opening a chat, receiving messages while visible, or returning to the tab
  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container || otherTypingUsers.length === 0) return;
    if (container.scrollHeight - container.scrollTop - container.clientHeight < 140) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [otherTypingUsers.length]);

  // Emit `chat:seen` when opening a chat, receiving messages while visible, or returning to the tab
  useEffect(() => {
    setText('');
    setEditingMsg(null);
    setOpenMenuKey(null);
    isTypingRef.current = false;
    lastTypingEmitRef.current = 0;
    if (stopTypingTimerRef.current) {
      clearTimeout(stopTypingTimerRef.current);
      stopTypingTimerRef.current = null;
    }
  }, [chat?.id]);

  // Emit `chat:seen` when opening a chat, receiving messages while visible, or returning to the tab
  useEffect(() => {
    if (!openMenuKey) return undefined;
    const close = () => setOpenMenuKey(null);
    const onKey = (e) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('click', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [openMenuKey]);

  // Emit `chat:seen` when opening a chat, receiving messages while visible, or returning to the tab
  useEffect(() => {
    if (!chat) return undefined;
    const triggerSeen = () => {
      if (document.visibilityState !== 'visible') return;
      const hasUnseen = messages.some(
        (m) =>
          m.type !== 'system' &&
          m.senderId !== currentUser.id &&
          !(m.receipts || []).some((r) => r.userId === currentUser.id && r.seenAt)
      );
      if (chat.unreadCount > 0 || hasUnseen) onMarkSeen(chat.id);
    };
    triggerSeen();
    document.addEventListener('visibilitychange', triggerSeen);
    return () => document.removeEventListener('visibilitychange', triggerSeen);
  }, [chat?.id, chat?.unreadCount, messages, currentUser.id, onMarkSeen]);

  // Emit `chat:seen` when opening a chat, receiving messages while visible, or returning to the tab
  useEffect(() => {
    const activeId = chat?.id;
    return () => {
      if (stopTypingTimerRef.current) clearTimeout(stopTypingTimerRef.current);
      if (isTypingRef.current && activeId) {
        onEmitTypingStop(activeId);
        isTypingRef.current = false;
      }
    };
  }, [chat?.id, onEmitTypingStop]);

  if (!chat) return <ChatEmptyState />;

  function triggerLoadOlder() {
    const container = messagesContainerRef.current;
    if (!container || !hasMoreMessages || loadingOlderMessages || olderSnapshotRef.current) return;
    olderSnapshotRef.current = { prevScrollHeight: container.scrollHeight, prevCount: messages.length };
    onLoadOlderMessages(chat.id);
  }

  function stopTypingNow() {
    if (stopTypingTimerRef.current) {
      clearTimeout(stopTypingTimerRef.current);
      stopTypingTimerRef.current = null;
    }
    if (isTypingRef.current) {
      isTypingRef.current = false;
      onEmitTypingStop(chat.id);
    }
  }

  function handleTextChange(e) {
    const val = e.target.value;
    setText(val);
    if (editingMsg) return;
    if (!val.trim()) {
      stopTypingNow();
      return;
    }
    const now = Date.now();
    if (!isTypingRef.current || now - lastTypingEmitRef.current > 2000) {
      isTypingRef.current = true;
      lastTypingEmitRef.current = now;
      onEmitTypingStart(chat.id);
    }
    if (stopTypingTimerRef.current) clearTimeout(stopTypingTimerRef.current);
    stopTypingTimerRef.current = setTimeout(stopTypingNow, 2500);
  }

  async function handleSend(e) {
    if (e) e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;

    if (editingMsg) {
      if (await onEditMessage(editingMsg.id, trimmed)) {
        setEditingMsg(null);
        setText('');
      }
      return;
    }

    stopTypingNow();
    onSendMessage(chat.id, trimmed);
    setText('');
    textareaRef.current?.focus();
  }

  return (
    <main className="chat-window">
      <ChatHeader
        chat={chat}
        currentUserId={currentUser.id}
        otherTypingUsers={otherTypingUsers}
        onStartCall={onStartCall}
        onOpenInfo={onOpenInfo}
        onBackMobile={onBackMobile}
      />

      {ongoingCall && !isInThisCall && (
        <div className="ongoing-call-banner">
          <span>
            Ongoing {ongoingCall.mediaType === 'video' ? 'Video' : 'Audio'} Call (
            {ongoingCall.participants.length} in call)
          </span>
          <button type="button" className="btn-chip" onClick={() => onJoinOngoingCall(chat)}>
            Join Call
          </button>
        </div>
      )}

      <div
        className="messages-container"
        ref={messagesContainerRef}
        onScroll={(e) => {
          if (e.currentTarget.scrollTop < 80) triggerLoadOlder();
        }}
      >
        {hasMoreMessages && (
          <div className="load-older-bar">
            <button
              type="button"
              className="btn-load-older"
              onClick={triggerLoadOlder}
              disabled={loadingOlderMessages}
            >
              {loadingOlderMessages ? 'Loading older messages...' : 'Load older messages'}
            </button>
          </div>
        )}

        {loadingMessages ? (
          <div className="messages-loading">Loading chat history...</div>
        ) : messagesError && messages.length === 0 ? (
          <div className="inline-error-box">
            <AlertCircle size={22} color="#ef5350" />
            <p>{messagesError}</p>
            <button
              type="button"
              className="btn-secondary retry-inline-btn"
              onClick={() => onRetryLoadMessages(chat.id)}
            >
              <RotateCcw size={14} /> Retry
            </button>
          </div>
        ) : messages.length === 0 ? (
          <div className="messages-empty-hint">
            <span>Say hello to start this conversation!</span>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const prev = idx > 0 ? messages[idx - 1] : null;
            const showDateDivider = !prev || !isSameDay(prev.createdAt, msg.createdAt);
            const msgKey = msg.id || msg.clientTempId;

            if (msg.type === 'system') {
              return (
                <React.Fragment key={msgKey}>
                  {showDateDivider && (
                    <div className="date-divider">
                      <span>{formatDateDivider(msg.createdAt)}</span>
                    </div>
                  )}
                  <div className="system-message-row">
                    <span>{msg.content}</span>
                  </div>
                </React.Fragment>
              );
            }

            const isMine = msg.senderId === currentUser.id;
            const showSenderName =
              chat.type === 'group' &&
              !isMine &&
              (!prev || prev.type === 'system' || prev.senderId !== msg.senderId || showDateDivider);

            return (
              <React.Fragment key={msgKey}>
                {showDateDivider && (
                  <div className="date-divider">
                    <span>{formatDateDivider(msg.createdAt)}</span>
                  </div>
                )}
                <MessageBubble
                  msg={msg}
                  isMine={isMine}
                  showSenderName={showSenderName}
                  isMenuOpen={openMenuKey === msgKey}
                  onToggleMenu={() => setOpenMenuKey(openMenuKey === msgKey ? null : msgKey)}
                  onCloseMenu={() => setOpenMenuKey(null)}
                  onOpenMessageInfo={onOpenMessageInfo}
                  onStartEdit={(m) => {
                    setEditingMsg(m);
                    setText(m.content);
                    setTimeout(() => textareaRef.current?.focus(), 0);
                  }}
                  onCopyMessage={onCopyMessage}
                  onOpenForward={onOpenForward}
                  onRetryFailed={(cid) => onRetryFailedMessage(chat.id, cid)}
                  onDismissFailed={(cid) => onDismissFailedMessage(chat.id, cid)}
                />
              </React.Fragment>
            );
          })
        )}

        {otherTypingUsers.length > 0 && (
          <div className="message-row incoming">
            <div className="message-bubble incoming typing-bubble">
              {chat.type === 'group' && (
                <div className="message-sender" style={{ color: '#00a884' }}>
                  {otherTypingUsers.map((u) => u.name).join(', ')}
                </div>
              )}
              <div className="typing-dots" aria-label="Typing">
                <span />
                <span />
                <span />
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      <MessageComposer
        text={text}
        editingMsg={editingMsg}
        textareaRef={textareaRef}
        onChange={handleTextChange}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
          }
        }}
        onBlur={stopTypingNow}
        onCancelEdit={() => {
          setEditingMsg(null);
          setText('');
        }}
        onSubmit={handleSend}
      />
    </main>
  );
}
