/**
 * @file Welcome placeholder rendered in the right pane when no chat is selected.
 */
import React from 'react';
import { Lock } from 'lucide-react';

/** Displays the MiniWhatsApp empty-selection splash card. */
export default function ChatEmptyState() {
  return (
    <main className="chat-empty">
      <div className="chat-empty-card">
        <div className="chat-empty-badge">MiniWhatsApp</div>
        <h2>Stay connected in real time</h2>
        <p>
          Select a chat from the sidebar or start a new 1-on-1 or group conversation. Supports audio &amp; video calls, 5-minute message editing, live delivery/seen ticks, and typing indicators.
        </p>
        <div className="chat-empty-footer">
          <Lock size={14} /> Powered by Node.js, MongoDB, Socket.IO &amp; WebRTC
        </div>
      </div>
    </main>
  );
}
