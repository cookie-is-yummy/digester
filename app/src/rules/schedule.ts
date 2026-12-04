import type { RuleTrigger } from './types';

/*
 * Cron schedules, read and written in the shapes the rule editor offers:
 * daily, weekdays, one day a week or one date a month, at one time. Anything
 * else (two times a day, several days) is a custom schedule: shown in words
 * where it can be (describe.ts), kept as it is, and replaced only if the
 * person picks a frequency. The person's own time zone throughout.
 */

export type Frequency = 'daily' | 'weekdays' | 'weekly' | 'monthly';

/** A schedule the editor can show and change. */
export type Schedule = {
  frequency: Frequency;
  /** Weekly: the day, 0 (Sunday) to 6. */
  day: number;
  /** Monthly: the date, 1 to 28 (so every month has it). */
  date: number;
  hour: number;
  minute: number;
};

/** A cron line taken apart: one minute, one or more hours, the days of the week or a date. */
export type CronParts = {
  minute: number;
  hours: number[];
  /** Days of the week (0 is Sunday), or null for any. */
  days: number[] | null;
  /** The date in the month, or null for any. */
  date: number | null;
};

const int = (s: string, max: number): number | null => (/^\d+$/.test(s) && +s <= max ? +s : null);

/** A cron list of numbers ("1,4", "1-5", "8,20"), or null for a shape not read here. */
function numbers(field: string, max: number, wrap?: number): number[] | null {
  const out = new Set<number>();
  for (const part of field.split(',')) {
    const range = /^(\d+)-(\d+)$/.exec(part);
    if (range) {
      const [a, b] = [+range[1], +range[2]];
      if (a > b || b > max) return null;
      for (let n = a; n <= b; n++) out.add(wrap ? n % wrap : n);
    } else {
      const n = int(part, max);
      if (n === null) return null;
      out.add(wrap ? n % wrap : n);
    }
  }
  return [...out].sort((a, b) => a - b);
}

/** Reads the cron shapes used here, or null. 0 or 7 is Sunday. */
export function parseCron(cron: string): CronParts | null {
  const f = cron.trim().split(/\s+/);
  if (f.length !== 5) return null;
  const [m, h, dom, mon, dow] = f;
  const minute = int(m, 59);
  const hours = numbers(h, 23);
  if (minute === null || !hours || hours.length === 0 || mon !== '*') return null;
  if (dom !== '*' && dow !== '*') return null;
  const days = dow === '*' ? null : numbers(dow, 7, 7);
  if (days && days.length === 0) return null;
  const date = dom === '*' ? null : int(dom, 31);
  if (dom !== '*' && (date === null || date === 0)) return null;
  return { minute, hours, days: days && days.length === 7 ? null : days, date };
}

/** The schedule a cron line is, or null if it's custom (not one the editor can show). */
export function scheduleOf(cron: string): Schedule | null {
  const p = parseCron(cron);
  if (!p || p.hours.length !== 1) return null;
  const base = { day: 1, date: 1, hour: p.hours[0], minute: p.minute };
  if (p.date !== null) return p.date <= 28 ? { ...base, frequency: 'monthly', date: p.date } : null;
  if (!p.days) return { ...base, frequency: 'daily' };
  if (p.days.join() === '1,2,3,4,5') return { ...base, frequency: 'weekdays' };
  if (p.days.length === 1) return { ...base, frequency: 'weekly', day: p.days[0] };
  return null;
}

export function cronOf(s: Schedule): string {
  const at = `${s.minute} ${s.hour}`;
  switch (s.frequency) {
    case 'daily':
      return `${at} * * *`;
    case 'weekdays':
      return `${at} * * 1-5`;
    case 'weekly':
      return `${at} * * ${s.day}`;
    case 'monthly':
      return `${at} ${s.date} * *`;
  }
}

/**
 * The person's time zone ("Europe/London"), sent with each schedule the
 * editor writes, so the backend runs it at their 9:00, not the server's.
 */
export function localTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

/** A schedule trigger for `cron` in the person's time zone. */
export function scheduleTrigger(cron: string): RuleTrigger {
  const timezone = localTimeZone();
  return { type: 'schedule', cron, ...(timezone ? { timezone } : {}) };
}

/** A schedule to start from when the person switches a rule to one. */
export const DEFAULT_SCHEDULE: Schedule = { frequency: 'daily', day: 1, date: 1, hour: 9, minute: 0 };

/**
 * When it next runs after `now`, for the triggers that run at set times.
 * Random ones get a time a few hours on (the backend picks the real one);
 * ones that run on an event have none.
 */
export function nextRunOf(when: RuleTrigger, now: Date = new Date()): string | undefined {
  switch (when.type) {
    case 'once':
      return new Date(when.at) > now ? when.at : undefined;
    case 'random':
      return new Date(now.getTime() + Math.round((7 * 24) / when.perWeek / 2) * 3_600_000).toISOString();
    case 'schedule': {
      const p = parseCron(when.cron);
      if (!p) return undefined;
      for (let k = 0; k <= 62; k++) {
        const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k);
        if (p.days && !p.days.includes(day.getDay())) continue;
        if (p.date !== null && day.getDate() !== p.date) continue;
        for (const hour of p.hours) {
          const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, p.minute);
          if (at > now) return at.toISOString();
        }
      }
      return undefined;
    }
    default:
      return undefined;
  }
}
