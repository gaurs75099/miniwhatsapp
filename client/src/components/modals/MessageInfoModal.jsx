/**
 * @file Modal showing message preview, edit time, and exact per-recipient Delivered/Seen timestamps.
 */
import React from 'react';
import { X, CheckCheck, Clock, Forward } from 'lucide-react';
import MessageStatus from '../chat/MessageStatus';
import { formatDateTime } from '../../utils/format';

/** Displays live Seen by, Delivered to, and Pending delivery receipts for a message. */
export default function MessageInfoModal({ message, currentUserId, onClose }) {
  if (!message) return null;

  const isMine = message.senderId === currentUserId;
  const receipts = message.receipts || [];
  const seenReceipts = receipts.filter((r) => r.seenAt);
  const deliveredReceipts = receipts.filter((r) => r.deliveredAt);
  const pendingReceipts = receipts.filter((r) => !r.deliveredAt);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Message Info</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="info-modal-body">
          <div className="info-modal-preview">
            {!isMine && <div className="info-sender-tag">Sent by {message.senderName}</div>}
            <div className={`message-bubble ${isMine ? 'outgoing' : 'incoming'} info-bubble`}>
              {message.isForwarded && (
                <div className="forwarded-label">
                  <Forward size={12} /> Forwarded
                </div>
              )}
              <div className="message-content">{message.content}</div>
              <div className="message-meta">
                {message.editedAt && <span className="message-edited">edited</span>}
                <span className="message-time">{formatDateTime(message.createdAt)}</span>
                {isMine && <MessageStatus status={message.status} receipts={receipts} />}
              </div>
            </div>
            {message.editedAt && (
              <div className="info-edited-note">Edited {formatDateTime(message.editedAt)}</div>
            )}
          </div>

          <div className="info-section">
            <div className="info-section-title">
              <CheckCheck size={16} color="#53bdeb" />
              <span>Seen by ({seenReceipts.length})</span>
            </div>
            {seenReceipts.length === 0 ? (
              <div className="info-empty">Not seen yet</div>
            ) : (
              seenReceipts.map((r) => (
                <div key={r.userId} className="info-receipt-row">
                  <span className="receipt-name">{r.name}</span>
                  <span className="receipt-times">{formatDateTime(r.seenAt)}</span>
                </div>
              ))
            )}
          </div>

          <div className="info-section">
            <div className="info-section-title">
              <CheckCheck size={16} color="#8696a0" />
              <span>Delivered to ({deliveredReceipts.length})</span>
            </div>
            {deliveredReceipts.length === 0 ? (
              <div className="info-empty">Waiting for recipient to come online</div>
            ) : (
              deliveredReceipts.map((r) => (
                <div key={r.userId} className="info-receipt-row">
                  <span className="receipt-name">{r.name}</span>
                  <span className="receipt-times">{formatDateTime(r.deliveredAt)}</span>
                </div>
              ))
            )}
          </div>

          {pendingReceipts.length > 0 && (
            <div className="info-section">
              <div className="info-section-title">
                <Clock size={15} color="#8696a0" />
                <span>Pending delivery ({pendingReceipts.length})</span>
              </div>
              {pendingReceipts.map((r) => (
                <div key={r.userId} className="info-receipt-row">
                  <span className="receipt-name">{r.name}</span>
                  <span className="receipt-times">Not delivered yet</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
