import { useCallback, useState } from 'react';
import { browserStorage } from '../storage';
import type { TrackerBarKind } from './types';

/*
 * The tracker's options, kept on this device for now: how breakdowns are
 * drawn, which bar chart is showing and how its bars are coloured, and the entertainment notice (A-012). The notice is off until the
 * person turns it on. On the backend it's `users.settings.entertainment_notice`
 * plus the preset rule it makes; here it's only remembered.
 */

export type ChartStyle = 'bars' | 'pies';

/** Bar charts in one colour, or split by where each bar's media came from. */
export type BarColour = 'none' | 'platform' | 'sourceKind';

export type EntertainmentNotice = {
  on: boolean;
  limitMinutes: number;
  period: 'day' | 'week';
};

export type TrackerSettings = { chart: ChartStyle; barColour: BarColour; barKind: TrackerBarKind; notice: EntertainmentNotice };

export const NOTICE_LIMITS = [30, 60, 90, 120, 180, 240] as const;

const DEFAULTS: TrackerSettings = { chart: 'bars', barColour: 'none', barKind: 'topics', notice: { on: false, limitMinutes: 90, period: 'day' } };
const BAR_KINDS: TrackerBarKind[] = ['topics', 'channels', 'weekdays', 'hours'];

function read(key: string): TrackerSettings {
  try {
    const raw = browserStorage()?.getItem(key);
    if (!raw) return DEFAULTS;
    const v = JSON.parse(raw) as Partial<TrackerSettings>;
    const n = (v.notice ?? {}) as Partial<EntertainmentNotice>;
    return {
      chart: v.chart === 'pies' ? 'pies' : 'bars',
      barColour: v.barColour === 'platform' || v.barColour === 'sourceKind' ? v.barColour : 'none',
      barKind: BAR_KINDS.includes(v.barKind as TrackerBarKind) ? (v.barKind as TrackerBarKind) : 'topics',
      notice: {
        on: n.on === true,
        limitMinutes: typeof n.limitMinutes === 'number' && n.limitMinutes > 0 ? n.limitMinutes : DEFAULTS.notice.limitMinutes,
        period: n.period === 'week' ? 'week' : 'day',
      },
    };
  } catch {
    return DEFAULTS;
  }
}

export function useTrackerSettings(key = 'sd.playground.tracker.v1') {
  const [settings, setSettings] = useState<TrackerSettings>(() => read(key));
  const update = useCallback(
    (change: (s: TrackerSettings) => TrackerSettings) =>
      setSettings((s) => {
        const next = change(s);
        try {
          browserStorage()?.setItem(key, JSON.stringify(next));
        } catch {
          // Not kept past this session.
        }
        return next;
      }),
    [key],
  );
  return [settings, update] as const;
}

/** "1h 30m", "45m". */
export function minutesLabel(m: number): string {
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m`;
}
