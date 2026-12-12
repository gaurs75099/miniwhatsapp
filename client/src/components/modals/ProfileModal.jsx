/**
 * @file Modal allowing the current user to edit their display name and about bio.
 */
import React, { useState } from 'react';
import { X } from 'lucide-react';
import { apiRequest } from '../../api/client';
import Avatar from '../common/Avatar';

/** Renders the current user's profile editor modal. */
export default function ProfileModal({ user, onClose, onUpdated }) {
  const [name, setName] = useState(user.name || '');
  const [about, setAbout] = useState(user.about || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSave(e) {
    e.preventDefault();
    if (!name.trim()) return setError('Display name cannot be empty.');
    setSaving(true);
    setError('');
    try {
      const res = await apiRequest('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: name.trim(), about: about.trim() }),
      });
      onUpdated(res.user);
      onClose();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Your Profile</h3>
          <button className="icon-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSave} className="modal-form">
          <div className="profile-modal-avatar">
            <Avatar name={name || user.name} color={user.avatarColor} isOnline={true} size={76} />
            <span className="muted-text">{user.phone}</span>
          </div>

          <div className="modal-fields">
            <label className="field-label" htmlFor="profile-name">Display Name</label>
            <input
              id="profile-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              required
            />

            <label className="field-label" htmlFor="profile-about">About</label>
            <input
              id="profile-about"
              type="text"
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              maxLength={140}
            />
          </div>

          {error && <div className="modal-error">{error}</div>}

          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
