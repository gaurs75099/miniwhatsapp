/**
 * @file Modal to create a new group chat with a name, optional description, and selected members.
 */
import React, { useState, useEffect } from 'react';
import { X, Check } from 'lucide-react';
import { apiRequest } from '../../api/client';
import Avatar from '../common/Avatar';

/** Renders the multi-select group creation modal. */
export default function NewGroupModal({ onClose, onGroupCreated }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [users, setUsers] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest('/users')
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
  }, []);

  function toggleUser(id) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleCreate(e) {
    e.preventDefault();
    if (!name.trim()) return setError('Please enter a group name.');
    if (selectedIds.length === 0) return setError('Select at least one member.');
    setSubmitting(true);
    setError('');
    try {
      const res = await apiRequest('/chats/group', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          memberIds: selectedIds,
        }),
      });
      onGroupCreated(res.chat);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Create New Group</h3>
          <button className="icon-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleCreate} className="modal-form">
          <div className="modal-fields">
            <label className="field-label" htmlFor="group-name">Group Name</label>
            <input
              id="group-name"
              type="text"
              placeholder="e.g. Friends Hangout"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              required
              autoFocus
            />

            <label className="field-label" htmlFor="group-desc">Description (optional)</label>
            <input
              id="group-desc"
              type="text"
              placeholder="What is this group about?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={200}
            />
          </div>

          {selectedIds.length > 0 && (
            <div className="selected-chips">
              {selectedIds.map((id) => {
                const u = users.find((x) => x.id === id);
                if (!u) return null;
                return (
                  <span key={id} className="chip" onClick={() => toggleUser(id)}>
                    {u.name} <X size={12} />
                  </span>
                );
              })}
            </div>
          )}

          <div className="modal-section-title">Select Members ({selectedIds.length} selected)</div>
          {error && <div className="modal-error">{error}</div>}

          <div className="modal-list compact">
            {loading ? (
              <div className="modal-empty">Loading users...</div>
            ) : users.length === 0 ? (
              <div className="modal-empty">No other registered users yet.</div>
            ) : (
              users.map((u) => {
                const checked = selectedIds.includes(u.id);
                return (
                  <button
                    type="button"
                    key={u.id}
                    className={`user-pick-row ${checked ? 'selected' : ''}`}
                    onClick={() => toggleUser(u.id)}
                  >
                    <Avatar name={u.name} color={u.avatarColor} isOnline={u.isOnline} size={38} />
                    <div className="user-pick-info">
                      <div className="user-pick-name">{u.name}</div>
                      <div className="user-pick-sub">{u.phone}</div>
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
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? 'Creating...' : 'Create Group'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
