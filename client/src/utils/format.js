/**
 * @file Date/time formatting, avatar initials, multi-tab session storage key, and clipboard helpers.
 */

/** Formats a epoch timestamp as local short time (e.g. "3:45 PM"). */
export function formatTime(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function isSameDay(ts1, ts2) {
  const d1 = new Date(ts1);
  const d2 = new Date(ts2);
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

/** Formats a timestamp for the sidebar chat list ("3:45 PM", "Yesterday", or "DD/MM/YYYY"). */
export function formatChatListTime(ts) {
  if (!ts) return '';
  const now = new Date();
  const d = new Date(ts);
  if (isSameDay(now.getTime(), d.getTime())) {
    return formatTime(ts);
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(yesterday.getTime(), d.getTime())) {
    return 'Yesterday';
  }
  return d.toLocaleDateString([], {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/** Formats a timestamp for chat date divider pills ("Today", "Yesterday", or "10 Dec 2026"). */
export function formatDateDivider(ts) {
  if (!ts) return '';
  const now = new Date();
  const d = new Date(ts);
  if (isSameDay(now.getTime(), d.getTime())) {
    return 'Today';
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(yesterday.getTime(), d.getTime())) {
    return 'Yesterday';
  }
  return d.toLocaleDateString([], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** Formats an offline user's `lastSeen` timestamp into human-readable WhatsApp status text. */
export function formatLastSeen(ts) {
  if (!ts) return 'offline';
  const now = new Date();
  const d = new Date(ts);
  const timeStr = formatTime(ts);

  if (isSameDay(now.getTime(), d.getTime())) {
    return `last seen today at ${timeStr}`;
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(yesterday.getTime(), d.getTime())) {
    return `last seen yesterday at ${timeStr}`;
  }
  const dateStr = d.toLocaleDateString([], {
    day: 'numeric',
    month: 'short',
    year: now.getFullYear() !== d.getFullYear() ? 'numeric' : undefined,
  });
  return `last seen ${dateStr} at ${timeStr}`;
}

/** Derives up to 2 uppercase initials from a display name for avatar circles. */
export function getInitials(name) {
  if (!name) return '?';
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Allows multi-account local testing via ?u=2, ?u=3 etc.
 * Plain URL uses standard localStorage key 'miniwa_token'.
 */
export function getTokenStorageKey() {
  if (typeof window === 'undefined') return 'miniwa_token';
  const params = new URLSearchParams(window.location.search);
  const u = params.get('u');
  return u ? `miniwa_token_${u}` : 'miniwa_token';
}

/** Formats full date + time for the Message Info modal ("Today at 3:45 PM", etc.). */
export function formatDateTime(ts) {
  if (!ts) return '';
  const now = new Date();
  const d = new Date(ts);
  const timeStr = formatTime(ts);

  if (isSameDay(now.getTime(), d.getTime())) {
    return `Today at ${timeStr}`;
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(yesterday.getTime(), d.getTime())) {
    return `Yesterday at ${timeStr}`;
  }
  const dateStr = d.toLocaleDateString([], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return `${dateStr} at ${timeStr}`;
}

/**
 * Copies text to clipboard using Clipboard API in secure contexts and a hidden
 * textarea fallback on plain HTTP LAN origins (e.g. mobile testing over Wi-Fi).
 */
export async function copyTextToClipboard(text) {
  if (!text) return false;
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.left = '-9999px';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    el.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}
