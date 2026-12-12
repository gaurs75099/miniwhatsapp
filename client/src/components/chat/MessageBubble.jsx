/**
 * @file Individual chat message bubble supporting forwarded tag, edited label, ticks, and retry/dismiss on send failure.
 */
import React from 'react';
import { Forward, AlertCircle } from 'lucide-react';
import MessageStatus from './MessageStatus';
import MessageActionMenu from './MessageActionMenu';
import { formatTime } from '../../utils/format';

const EDIT_WINDOW_MS = 5 * 60 * 1000;

/** Renders an incoming or outgoing text message bubble with its 3-dot action menu. */
export default function MessageBubble({
  msg,
  isMine,
  showSenderName,
  isMenuOpen,
  onToggleMenu,
  onCloseMenu,
  onOpenMessageInfo,
  onStartEdit,
  onCopyMessage,
  onOpenForward,
  onRetryFailed,
  onDismissFailed,
}) {
  const canEdit = isMine && Boolean(msg.id) && Date.now() - msg.createdAt < EDIT_WINDOW_MS;

  return (
    <div className={`message-row ${isMine ? 'outgoing' : 'incoming'}`}>
      <div className={`message-bubble ${isMine ? 'outgoing' : 'incoming'} has-menu`}>
        <MessageActionMenu
          isOpen={isMenuOpen}
          canEdit={canEdit}
          onToggle={onToggleMenu}
          onClose={onCloseMenu}
          onInfo={() => onOpenMessageInfo(msg)}
          onEdit={() => onStartEdit(msg)}
          onCopy={() => onCopyMessage(msg)}
          onForward={() => onOpenForward(msg)}
        />

        {showSenderName && (
          <div className="message-sender" style={{ color: msg.senderAvatarColor || '#53bdeb' }}>
            {msg.senderName}
          </div>
        )}

        {msg.isForwarded && (
          <div className="forwarded-label">
            <Forward size={12} /> Forwarded
          </div>
        )}

        <div className="message-content">{msg.content}</div>

        {msg.sendError && (
          <div className="msg-send-error">
            <span>
              <AlertCircle size={12} /> {msg.sendError}
            </span>
            <div className="msg-send-error-actions">
              <button type="button" onClick={() => onRetryFailed(msg.clientTempId)}>
                Retry
              </button>
              <button type="button" onClick={() => onDismissFailed(msg.clientTempId)}>
                Dismiss
              </button>
            </div>
          </div>
        )}

        <div className="message-meta">
          {msg.editedAt && <span className="message-edited">edited</span>}
          <span className="message-time">{formatTime(msg.createdAt)}</span>
          {isMine && (
            <MessageStatus status={msg.status} receipts={msg.receipts} showPopover={true} />
          )}
        </div>
      </div>
    </div>
  );
}
