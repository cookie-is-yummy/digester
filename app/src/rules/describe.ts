import type { RuleEvent, RuleTrigger } from './types';

/*
 * A rule's trigger in words, as the Rules page shows it: "Every Sunday at
 * 10:00 AM", "Daily at 8:00 AM", "Random, 10 times a week", "Every email
 * received". Schedules are read from the common shapes of cron; anything
 * else is shown as the cron itself.
 */

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const EVENTS: Record<RuleEvent, string> = {
  'email.received': 'Every email received',
  'calendar.changed': 'Every event modification',
  'item.saved': 'Everything you save',
  'session.ended': 'After every scroll session',
};

function time(hour: number, minute: number): string {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

const ordinal = (n: number) => {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${suffix}`;
};

const int = (s: string, max: number): number | null => (/^\d+$/.test(s) && +s <= max ? +s : null);

/** The days in a cron day-of-week field (0 or 7 is Sunday), or null for a shape not read here. */
function days(field: string): number[] | null {
  const out = new Set<number>();
  for (const part of field.split(',')) {
    const range = /^(\d)-(\d)$/.exec(part);
    if (range) {
      const [a, b] = [+range[1], +range[2]];
      if (a > b || b > 7) return null;
      for (let d = a; d <= b; d++) out.add(d % 7);
    } else {
      const d = int(part, 7);
      if (d === null) return null;
      out.add(d % 7);
    }
  }
  return [...out].sort((a, b) => a - b);
}

const list = (words: string[]) => (words.length <= 2 ? words.join(' and ') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);

/** A cron schedule in words, or null when it isn't one of the shapes read here. */
export function describeCron(cron: string): string | null {
  const f = cron.trim().split(/\s+/);
  if (f.length !== 5) return null;
  const [m, h, dom, mon, dow] = f;
  const minute = int(m, 59);
  const hour = int(h, 23);
  if (minute === null || hour === null || mon !== '*') return null;
  const at = time(hour, minute);
  if (dom === '*' && dow === '*') return `Daily at ${at}`;
  if (dom === '*') {
    const ds = days(dow);
    if (!ds || ds.length === 0) return null;
    if (ds.length === 7) return `Daily at ${at}`;
    if (ds.join() === '1,2,3,4,5') return `Weekdays at ${at}`;
    if (ds.join() === '0,6') return `Weekends at ${at}`;
    if (ds.length === 1) return `Every ${DAYS[ds[0]]} at ${at}`;
    return `${list(ds.map((d) => `${DAYS[d]}s`))} at ${at}`;
  }
  const day = int(dom, 31);
  if (dow === '*' && day !== null && day > 0) return `Monthly on the ${ordinal(day)} at ${at}`;
  return null;
}

/** An ISO 8601 duration of days or weeks before a date ("-P3D") in words, or null. */
function describeOffset(offset: string): string | null {
  const match = /^-P(\d+)([DW])$/.exec(offset);
  if (!match) return null;
  const n = +match[1] * (match[2] === 'W' ? 7 : 1);
  if (n === 0) return 'On the day of each deadline';
  return `${n} ${n === 1 ? 'day' : 'days'} before each deadline`;
}

/** "Once, Dec 5 at 9:00 AM" (with the year if it isn't this one). */
function describeOnce(at: string, now: Date): string {
  const d = new Date(at);
  const day = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
  return `Once, ${day} at ${time(d.getHours(), d.getMinutes())}`;
}

export function describeTrigger(when: RuleTrigger, now: Date = new Date()): string {
  switch (when.type) {
    case 'once':
      return describeOnce(when.at, now);
    case 'schedule':
      return describeCron(when.cron) ?? `On the schedule ${when.cron}`;
    case 'random':
      return `Random, ${when.perWeek} ${when.perWeek === 1 ? 'time' : 'times'} a week`;
    case 'input_event':
      return EVENTS[when.event];
    case 'deadline':
      return describeOffset(when.offset) ?? 'Before each deadline';
  }
}

/** Runs at set times (a clock beside it), rather than when something happens (a bolt). */
export const isTimed = (when: RuleTrigger) => when.type === 'once' || when.type === 'schedule' || when.type === 'random';
