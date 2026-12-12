/**
 * @file Side drawer displaying 1-on-1 contact details or group participants, Add Member picker, and Leave Group.
 */
import React, { useState, useEffect } from 'react';
import { X, UserPlus, LogOut, Trash2 } from 'lucide-react';
import { apiRequest } from '../../api/client';
import Avatar from '../common/Avatar';
import { formatLastSeen } from '../../utils/format';

/** Renders contact info or group member management drawer. */
export default function GroupInfoDrawer({ chat, currentUser, onClose, onChatUpdated, onLeftGroup }) {
  const [showAdd, setShowAdd] = useState(false);
  const [candidates, setCandidates] = useState([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!showAdd || !chat) return undefined;
    let active = true;
    setLoadingCandidates(true);
    apiRequest('/users')
      .then((res) => {
        if (!active) return;
        const memberIds = new Set(chat.members.map((m) => m.id));
        setCandidates((res.users || []).filter((u) => !memberIds.has(u.id)));
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoadingCandidates(false);
      });
    return () => {
      active = false;
    };
  }, [showAdd, chat]);

  if (!chat) return null;
  const myMembership = chat.members.find((m) => m.id === currentUser.id);
  const amAdmin = myMembership && myMembership.role === 'admin';

  async function handleAddMember(userId) {
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest(`/chats/${chat.id}/members`, {
        method: 'POST',
        body: JSON.stringify({ userIds: [userId] }),
      });
      onChatUpdated(res.chat);
      setShowAdd(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveOrLeave(targetUserId) {
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/chats/${chat.id}/members/${targetUserId}`, { method: 'DELETE' });
      if (targetUserId === currentUser.id) onLeftGroup(chat.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside className="info-drawer">
      <header className="drawer-header">
        <button className="icon-btn" onClick={onClose}>
          <X size={20} />
        </button>
        <h3>{chat.type === 'group' ? 'Group Info' : 'Contact Info'}</h3>
      </header>

      <div className="drawer-body">
        <div className="drawer-hero">
          <Avatar
            name={chat.name}
            color={chat.avatarColor}
            isGroup={chat.type === 'group'}
            isOnline={chat.type === 'direct' && chat.peer && chat.peer.isOnline}
            size={84}
          />
          <h2>{chat.name}</h2>
          {chat.type === 'direct' && chat.peer ? (
            <>
              <p className="drawer-sub">{chat.peer.phone}</p>
              <p className={`drawer-status ${chat.peer.isOnline ? 'online-text' : ''}`}>
                {chat.peer.isOnline ? 'online' : formatLastSeen(chat.peer.lastSeen)}
              </p>
              <div className="drawer-about-box">
                <span className="field-label">About</span>
                <p>{chat.peer.about}</p>
              </div>
            </>
          ) : (
            <>
              <p className="drawer-sub">Group · {chat.members.length} participants</p>
              {chat.description && <p className="drawer-desc">{chat.description}</p>}
            </>
          )}
        </div>

        {error && <div className="modal-error">{error}</div>}

        {chat.type === 'group' && (
          <div className="drawer-section">
            <div className="drawer-section-header">
              <span>{chat.members.length} Participants</span>
              <button className="btn-link" onClick={() => setShowAdd((p) => !p)} disabled={busy}>
                <UserPlus size={15} /> {showAdd ? 'Cancel' : 'Add member'}
              </button>
            </div>

            {showAdd && (
              <div className="add-member-box">
                {loadingCandidates ? (
                  <p className="muted-text">Loading users...</p>
                ) : candidates.length === 0 ? (
                  <p className="muted-text">All registered users are already in this group.</p>
                ) : (
                  candidates.map((u) => (
                    <button
                      key={u.id}
                      className="user-pick-row"
                      onClick={() => handleAddMember(u.id)}
                      disabled={busy}
                    >
                      <Avatar name={u.name} color={u.avatarColor} isOnline={u.isOnline} size={34} />
                      <div className="user-pick-info">
                        <div className="user-pick-name">{u.name}</div>
                        <div className="user-pick-sub">{u.phone}</div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}

            <div className="member-list">
              {chat.members.map((m) => (
                <div key={m.id} className="member-row">
                  <Avatar name={m.name} color={m.avatarColor} isOnline={m.isOnline} size={38} />
                  <div className="member-info">
                    <div className="member-name-row">
                      <span>{m.id === currentUser.id ? `${m.name} (You)` : m.name}</span>
                      {m.role === 'admin' && <span className="admin-badge">Admin</span>}
                    </div>
                    <div className="member-sub">
                      {m.isOnline ? <span className="online-text">online</span> : formatLastSeen(m.lastSeen)}
                    </div>
                  </div>
                  {amAdmin && m.id !== currentUser.id && (
                    <button
                      className="icon-btn danger"
                      title="Remove member"
                      onClick={() => handleRemoveOrLeave(m.id)}
                      disabled={busy}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <button
              className="btn-danger leave-btn"
              onClick={() => handleRemoveOrLeave(currentUser.id)}
              disabled={busy}
            >
              <LogOut size={16} /> Leave Group
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
