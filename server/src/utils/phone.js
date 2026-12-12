const AVATAR_PALETTE = [
  '#00a884',
  '#25d366',
  '#34b7f1',
  '#7c69ef',
  '#e06c75',
  '#d19a66',
  '#e5c07b',
  '#56b6c2',
  '#c678dd',
  '#008069',
];

/**
 * Normalize a phone number string to E.164-like format.
 * - Strips spaces, dashes, parentheses, and leading 0s on 11-digit local numbers if needed.
 * - 10 digits -> +91<10 digits>
 * - 11-15 digits -> +<digits>
 * Returns null if invalid.
 */
function normalizePhone(raw) {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  const trimmed = String(raw).trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');

  if (!hasPlus && digits.length === 10) {
    return `+91${digits}`;
  }
  if (!hasPlus && digits.length === 11 && digits.startsWith('0')) {
    return `+91${digits.slice(1)}`;
  }
  if (digits.length >= 11 && digits.length <= 15) {
    return `+${digits}`;
  }
  return null;
}

/**
 * Deterministically pick an avatar color from a seed string.
 */
function pickAvatarColor(seed) {
  const str = String(seed || 'miniwhatsapp');
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

module.exports = {
  normalizePhone,
  pickAvatarColor,
};
