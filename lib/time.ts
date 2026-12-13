// Conversation-history timestamps (Phase 6, 2026-12-13): compact, local-time
// labels that are stable across Chromium builds without locale surprises.

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function pad(value: number): string {
  return value.toString().padStart(2, '0');
}

/** Formats one ISO timestamp as local `HH:MM`; invalid input yields ''. */
export function formatClockTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Compact duration for the assistant footer: `<1s`, `12s`, `3m 5s`, or
 * `1h 2m`. Rounds to whole seconds.
 */
export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 1000) {
    return '<1s';
  }
  const totalSeconds = Math.round(ms / 1000);
  if (totalSeconds < 60) {
    return `${totalSeconds}s`;
  }
  const totalMinutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (totalMinutes < 60) {
    return `${totalMinutes}m ${seconds}s`;
  }
  const hours = Math.floor(totalMinutes / 60);
  return `${hours}h ${totalMinutes % 60}m`;
}

/**
 * Formats one ISO timestamp as `HH:MM` today, `Yesterday`, `Mon D` this year,
 * or `Mon D, YYYY` for older entries. Invalid input yields an empty string.
 */
export function formatHistoryDate(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  if (date.toDateString() === now.toDateString()) {
    return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    return 'Yesterday';
  }
  const monthDay = `${MONTHS[date.getMonth()]} ${date.getDate()}`;
  return date.getFullYear() === now.getFullYear()
    ? monthDay
    : `${monthDay}, ${date.getFullYear()}`;
}
