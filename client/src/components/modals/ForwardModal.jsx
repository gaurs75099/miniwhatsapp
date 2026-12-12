/**
 * @file Modal allowing a user to search and forward a message to one or multiple chats/groups.
 */
import React, { useState, useMemo } from 'react';
import { X, Search, Check, Send } from 'lucide-react';
import Avatar from '../common/Avatar';

/** Renders a searchable multi-select chat picker for forwarding a message. */
export default function ForwardModal({ message, chats, onClose, onConfirmForward }) {
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);

  const filteredChats = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter((c) => {
      if (c.name.toLowerCase().includes(q)) return true;
      return Boolean(c.peer?.phone?.toLowerCase().includes(q));
    });
  }, [chats, query]);

  if (!message) return null;

  function toggleChat(chatId) {
    setSelectedIds((prev) =>
      prev.includes(chatId) ? prev.filter((id) => id !== chatId) : [...prev, chatId]
    );
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Forward Message</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (selectedIds.length > 0) onConfirmForward(selectedIds, message);
          }}
          className="modal-form"
        >
          <div className="forward-preview-box">
            <div className="field-label">Message</div>
            <div className="forward-preview-text">{message.content}</div>
          </div>

          <div className="search-box">
            <Search size={16} className="search-icon" />
            <input
              type="text"
              placeholder="Search chats or groups..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
          </div>

          <div className="modal-section-title">Forward to ({selectedIds.length} selected)</div>

          <div className="modal-list compact">
            {filteredChats.length === 0 ? (
              <div className="modal-empty">No chats found.</div>
            ) : (
              filteredChats.map((c) => {
                const checked = selectedIds.includes(c.id);
                return (
                  <button
                    type="button"
                    key={c.id}
                    className={`user-pick-row ${checked ? 'selected' : ''}`}
                    onClick={() => toggleChat(c.id)}
                  >
                    <Avatar
                      name={c.name}
                      color={c.avatarColor}
                      isGroup={c.type === 'group'}
                      isOnline={c.type === 'direct' && c.peer && c.peer.isOnline}
                      size={38}
                    />
                    <div className="user-pick-info">
                      <div className="user-pick-name">{c.name}</div>
                      <div className="user-pick-sub">
                        {c.type === 'group' ? `Group · ${c.members.length} members` : c.peer?.phone || 'Direct chat'}
                      </div>
                    </div>
                    <div className={`check-circle ${checked ? 'checked' : ''}`}>
                      {checked && <Check size={14} color="#fff" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary forward-submit-btn" disabled={selectedIds.length === 0}>
              <Send size={15} /> Forward
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
