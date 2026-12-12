/**
 * @file Per-message 3-dot dropdown menu offering Message Info, 5-minute Edit, Copy, and Forward.
 */
import React from 'react';
import { MoreVertical, Info, Pencil, Copy, Forward } from 'lucide-react';

/** Renders the floating 3-dot trigger and action menu anchored to a message bubble. */
export default function MessageActionMenu({
  isOpen,
  canEdit,
  onToggle,
  onClose,
  onInfo,
  onEdit,
  onCopy,
  onForward,
}) {
  return (
    <div className="msg-menu-anchor" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        className={`msg-menu-trigger ${isOpen ? 'open' : ''}`}
        aria-label="Message options"
        onClick={onToggle}
      >
        <MoreVertical size={15} />
      </button>

      {isOpen && (
        <div className="msg-action-menu">
          <button
            type="button"
            className="msg-action-item"
            onClick={() => {
              onClose();
              onInfo();
            }}
          >
            <Info size={15} />
            <span>Message Info</span>
          </button>

          {canEdit && (
            <button
              type="button"
              className="msg-action-item"
              onClick={() => {
                onClose();
                onEdit();
              }}
            >
              <Pencil size={15} />
              <span>Edit (5 min)</span>
            </button>
          )}

          <button
            type="button"
            className="msg-action-item"
            onClick={() => {
              onClose();
              onCopy();
            }}
          >
            <Copy size={15} />
            <span>Copy</span>
          </button>

          <button
            type="button"
            className="msg-action-item"
            onClick={() => {
              onClose();
              onForward();
            }}
          >
            <Forward size={15} />
            <span>Forward</span>
          </button>
        </div>
      )}
    </div>
  );
}
