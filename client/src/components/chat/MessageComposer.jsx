/**
 * @file Message input bar supporting Enter-to-send, Shift+Enter newlines, and inline 5-minute edit mode.
 */
import React from 'react';
import { Send, Pencil, X, Check } from 'lucide-react';

/** Renders the bottom composer textarea, edit-mode preview banner, and send/save button. */
export default function MessageComposer({
  text,
  editingMsg,
  textareaRef,
  onChange,
  onKeyDown,
  onBlur,
  onCancelEdit,
  onSubmit,
}) {
  return (
    <>
      {editingMsg && (
        <div className="edit-mode-banner">
          <div className="edit-mode-info">
            <Pencil size={15} color="#00a884" />
            <div className="edit-mode-text">
              <span className="edit-mode-label">Editing message</span>
              <span className="edit-mode-preview">{editingMsg.content}</span>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onCancelEdit} title="Cancel edit">
            <X size={18} />
          </button>
        </div>
      )}

      <form className="chat-composer" onSubmit={onSubmit}>
        <textarea
          ref={textareaRef}
          rows={1}
          placeholder={
            editingMsg
              ? 'Update your message...'
              : 'Type a message (Enter to send, Shift+Enter for new line)'
          }
          value={text}
          onChange={onChange}
          onKeyDown={onKeyDown}
          onBlur={onBlur}
        />
        <button
          type="submit"
          className="send-btn"
          disabled={!text.trim()}
          aria-label={editingMsg ? 'Save edit' : 'Send message'}
        >
          {editingMsg ? <Check size={20} /> : <Send size={20} />}
        </button>
      </form>
    </>
  );
}
