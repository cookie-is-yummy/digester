import type { ScrollSession } from './types';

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

/**
 * Labels for a list of sessions: the day, and the time as well where another
 * session in the list was on the same day ("Today, 9:40 AM").
 */
export function sessionLabels(sessions: readonly ScrollSession[], now: Date = new Date()): string[] {
  const days = sessions.map((s) => sessionDay(s.startedAt, now));
  return sessions.map((s, i) => {
    const shared = days.some((d, j) => j !== i && d === days[i]);
    if (!shared) return days[i];
    const time = s.startedAt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    return `${days[i]}, ${time}`;
  });
}
