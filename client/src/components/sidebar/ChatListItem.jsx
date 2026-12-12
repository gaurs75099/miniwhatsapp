/**
 * @file Single chat preview row in the sidebar (shows avatar, online dot, typing, ticks, unread count).
 */
import React from 'react';
import Avatar from '../common/Avatar';
import MessageStatus from '../chat/MessageStatus';
import { formatChatListTime } from '../../utils/format';

/** Renders an individual 1-on-1 or group chat row in the sidebar list. */
export default function ChatListItem({ chat, isActive, currentUserId, typingUsers, onSelect }) {
  const otherTyping = (typingUsers || []).filter((u) => u.id !== currentUserId);
  const isDirectOnline = chat.type === 'direct' && chat.peer && chat.peer.isOnline;
  const lastMsg = chat.lastMessage;
  const isLastMine = lastMsg && lastMsg.senderId === currentUserId;

  let typingText = '';
  if (otherTyping.length > 0) {
    typingText =
      chat.type === 'direct'
        ? 'typing...'
        : otherTyping.length === 1
        ? `${otherTyping[0].name} is typing...`
        : `${otherTyping.length} people are typing...`;
  }

  return (
    <div className={`chat-row ${isActive ? 'active' : ''}`} onClick={() => onSelect(chat.id)}>
      <Avatar
        name={chat.name}
        color={chat.avatarColor}
        isGroup={chat.type === 'group'}
        isOnline={isDirectOnline}
        size={48}
      />

      <div className="chat-row-body">
        <div className="chat-row-top">
          <span className="chat-row-name">{chat.name}</span>
          <span className={`chat-row-time ${chat.unreadCount > 0 ? 'unread' : ''}`}>
            {lastMsg ? formatChatListTime(lastMsg.createdAt) : ''}
          </span>
        </div>

        <div className="chat-row-bottom">
          <div className="chat-row-preview">
            {typingText ? (
              <span className="typing-preview">{typingText}</span>
            ) : lastMsg ? (
              lastMsg.type === 'system' ? (
                <span className="preview-text preview-system">{lastMsg.content}</span>
              ) : (
                <>
                  {isLastMine && <MessageStatus status={lastMsg.status} receipts={lastMsg.receipts} />}
                  <span className="preview-text">
                    {chat.type === 'group' && !isLastMine
                      ? `${lastMsg.senderName}: ${lastMsg.content}`
                      : lastMsg.content}
                  </span>
                </>
              )
            ) : (
              <span className="preview-placeholder">
                {chat.type === 'group' ? `${chat.members.length} members` : 'Tap to start messaging'}
              </span>
            )}
          </div>

          {chat.unreadCount > 0 && <span className="unread-badge">{chat.unreadCount}</span>}
        </div>
      </div>
    </div>
  );
}
