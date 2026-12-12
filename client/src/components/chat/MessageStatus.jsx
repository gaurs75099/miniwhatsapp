/**
 * @file WhatsApp-style message receipt ticks (`sent`, `delivered`, `seen`) with optional receipt popover.
 */
import React, { useState } from 'react';
import { formatTime } from '../../utils/format';

function SingleTick({ color }) {
  return (
    <svg width="16" height="11" viewBox="0 0 16 11" fill="none" aria-label="Sent">
      <path
        d="M11.071.653a.457.457 0 0 0-.304-.102.493.493 0 0 0-.381.178l-6.19 7.636-2.405-2.272a.463.463 0 0 0-.336-.146.47.47 0 0 0-.343.146l-.311.31a.445.445 0 0 0-.14.337c0 .136.047.25.14.343l2.996 2.996a.724.724 0 0 0 .501.203.697.697 0 0 0 .546-.266l6.646-8.417a.497.497 0 0 0 .108-.299.441.441 0 0 0-.19-.374l-.337-.273Z"
        fill={color}
      />
    </svg>
  );
}

function DoubleTick({ color, label }) {
  return (
    <svg width="16" height="11" viewBox="0 0 16 11" fill="none" aria-label={label}>
      <path
        d="M11.071.653a.457.457 0 0 0-.304-.102.493.493 0 0 0-.381.178l-6.19 7.636-2.405-2.272a.463.463 0 0 0-.336-.146.47.47 0 0 0-.343.146l-.311.31a.445.445 0 0 0-.14.337c0 .136.047.25.14.343l2.996 2.996a.724.724 0 0 0 .501.203.697.697 0 0 0 .546-.266l6.646-8.417a.497.497 0 0 0 .108-.299.441.441 0 0 0-.19-.374l-.337-.273Z"
        fill={color}
      />
      <path
        d="M15.071.653a.457.457 0 0 0-.304-.102.493.493 0 0 0-.381.178l-6.19 7.636-1.2-1.134-.65.802 1.547 1.547a.724.724 0 0 0 .501.203.697.697 0 0 0 .546-.266l6.646-8.417a.497.497 0 0 0 .108-.299.441.441 0 0 0-.19-.374l-.337-.273Z"
        fill={color}
      />
    </svg>
  );
}

export default function MessageStatus({ status, receipts = [], showPopover = false }) {
  const [open, setOpen] = useState(false);

  const summaryTitle = receipts.length
    ? receipts
        .map((r) => {
          const d = r.deliveredAt ? `Delivered ${formatTime(r.deliveredAt)}` : 'Not delivered yet';
          const s = r.seenAt ? `Seen ${formatTime(r.seenAt)}` : 'Not seen';
          return `${r.name}: ${d} | ${s}`;
        })
        .join('\n')
    : status === 'seen'
    ? 'Seen'
    : status === 'delivered'
    ? 'Delivered'
    : 'Sent';

  const icon =
    status === 'seen' ? (
      <DoubleTick color="#53bdeb" label="Seen" />
    ) : status === 'delivered' ? (
      <DoubleTick color="#8696a0" label="Delivered" />
    ) : (
      <SingleTick color="#8696a0" />
    );

  return (
    <span
      className="msg-status-wrap"
      title={summaryTitle}
      onClick={(e) => {
        if (!showPopover || receipts.length === 0) return;
        e.stopPropagation();
        setOpen((prev) => !prev);
      }}
    >
      {icon}
      {showPopover && open && receipts.length > 0 && (
        <div className="receipts-popover" onClick={(e) => e.stopPropagation()}>
          <div className="receipts-popover-title">Message Info</div>
          {receipts.map((r) => (
            <div key={r.userId} className="receipt-row">
              <span className="receipt-name">{r.name}</span>
              <span className="receipt-times">
                {r.seenAt
                  ? `Seen ${formatTime(r.seenAt)}`
                  : r.deliveredAt
                  ? `Delivered ${formatTime(r.deliveredAt)}`
                  : 'Pending delivery'}
              </span>
            </div>
          ))}
        </div>
      )}
    </span>
  );
}
