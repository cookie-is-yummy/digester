const DAY_MS = 24 * 60 * 60 * 1000;

/** Midnight at the start of a date's day, in local time. */
function dayStart(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/**
 * When a session was, as the history labels it: "Today", "Yesterday", or the
 * date ("Nov 23"; "Nov 23, 2025" in another year than `now`'s).
 */
export function sessionDay(date: Date, now: Date = new Date()): string {
  const days = Math.round((dayStart(now) - dayStart(date)) / DAY_MS);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}

/** The time a session began, as "9:15 PM". */
export function sessionTime(date: Date): string {
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}
