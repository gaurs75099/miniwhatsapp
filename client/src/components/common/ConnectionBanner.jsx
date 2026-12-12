/**
 * @file Top status banner displayed when the browser is offline or Socket.IO is reconnecting.
 */
import React from 'react';

/** Renders an offline/reconnecting alert bar with a manual Retry action. */
export default function ConnectionBanner({ status, onRetry }) {
  if (status === 'connected') return null;
  return (
    <div className={`connection-banner ${status}`}>
      <span>
        {status === 'offline'
          ? 'You are offline — messages will sync when internet returns'
          : 'Reconnecting to MiniWhatsApp server...'}
      </span>
      <button type="button" className="banner-retry-btn" onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}
