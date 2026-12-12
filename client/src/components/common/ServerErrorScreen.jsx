/**
 * @file Full-screen fallback shown when session verification fails due to backend outage.
 */
import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

/** Displays server unavailability notice with manual Retry Now and Sign Out actions. */
export default function ServerErrorScreen({ message, onRetry, onLogout }) {
  return (
    <div className="server-error-screen">
      <div className="error-boundary-card">
        <div className="error-boundary-icon">
          <AlertTriangle size={34} color="#ef5350" />
        </div>
        <h2>Server Unavailable</h2>
        <p className="error-boundary-msg">{message}</p>
        <p className="muted-text">Auto-retrying every 5 seconds...</p>
        <div className="error-boundary-actions">
          <button type="button" className="btn-secondary" onClick={onLogout}>
            Sign Out
          </button>
          <button type="button" className="btn-primary" onClick={onRetry}>
            <RotateCcw size={15} /> Retry Now
          </button>
        </div>
      </div>
    </div>
  );
}
