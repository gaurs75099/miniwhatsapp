/**
 * @file Circular user/group avatar component with initials fallback and live green online indicator.
 */
import React from 'react';
import { Users } from 'lucide-react';
import { getInitials } from '../../utils/format';

/** Renders a colored avatar circle with optional green presence dot. */
export default function Avatar({ name, color = '#00a884', isGroup = false, isOnline = false, size = 44 }) {
  return (
    <div
      className="avatar"
      style={{
        width: size,
        height: size,
        minWidth: size,
        backgroundColor: color || '#00a884',
        fontSize: Math.round(size * 0.38),
      }}
    >
      {isGroup ? <Users size={Math.round(size * 0.48)} color="#fff" /> : getInitials(name)}
      {!isGroup && isOnline && <span className="online-dot" />}
    </div>
  );
}
