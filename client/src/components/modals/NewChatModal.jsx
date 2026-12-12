/**
 * @file Modal to search registered users by name/mobile and start or open a 1-on-1 chat.
 */
import React, { useState, useEffect } from 'react';
import { X, Search } from 'lucide-react';
import { apiRequest } from '../../api/client';
import Avatar from '../common/Avatar';
import { formatLastSeen } from '../../utils/format';

/** Renders a searchable directory of registered users to start a direct chat. */
export default function NewChatModal({ onClose, onChatStarted }) {
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creatingId, setCreatingId] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest(`/users?q=${encodeURIComponent(query.trim())}`)
      .then((res) => {
        if (active) setUsers(res.users || []);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query]);

  async function handleStartChat(targetUserId) {
    setCreatingId(targetUserId);
    setError('');
    try {
      const res = await apiRequest('/chats/direct', {
        method: 'POST',
        body: JSON.stringify({ targetUserId }),
      });
      onChatStarted(res.chat);
    } catch (err) {
      setError(err.message);
      setCreatingId(null);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>New 1-on-1 Chat</h3>
          <button className="icon-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="modal-search">
          <div className="search-box">
            <Search size={16} className="search-icon" />
            <input
              type="text"
              placeholder="Search registered users by name or mobile..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
          </div>
        </div>

        {error && <div className="modal-error">{error}</div>}

        <div className="modal-list">
          {loading ? (
            <div className="modal-empty">Loading users...</div>
          ) : users.length === 0 ? (
            <div className="modal-empty">
              No other users found. Open another tab with <code>?u=2</code> and register a second mobile number to chat!
            </div>
          ) : (
            users.map((u) => (
              <button
                key={u.id}
                className="user-pick-row"
                onClick={() => handleStartChat(u.id)}
                disabled={creatingId === u.id}
              >
                <Avatar name={u.name} color={u.avatarColor} isOnline={u.isOnline} size={42} />
                <div className="user-pick-info">
                  <div className="user-pick-name">{u.name}</div>
                  <div className="user-pick-sub">
                    {u.phone} ·{' '}
                    <span className={u.isOnline ? 'online-text' : ''}>
                      {u.isOnline ? 'online' : formatLastSeen(u.lastSeen)}
                    </span>
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
