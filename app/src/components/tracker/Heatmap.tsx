import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { HEAT, heatLevels } from '../../tracker/colours';
import { dayKey, fromKey } from '../../tracker/stats';
import { ChartTip, type TipAt } from './ChartTip';

/*
 * One square per day, a column per week (Sunday at the top), as in
 * history.svg: weekday names down the left, months along the bottom. A
 * day's colour is its count against the quartiles of the days that have
 * anything. Pointing at a day shows its count; clicking it (or Enter on the
 * focused day; arrows move) opens that day.
 */

const CELL = 11;
const PITCH = 14;
const LEFT = 64;
const BOTTOM = 22;
const DAY_NAMES: [number, string][] = [
  [1, 'monday'],
  [3, 'wednesday'],
  [5, 'friday'],
];

export type HeatmapProps = {
  from: string;
  to: string;
  counts: readonly number[];
  /** The open day, outlined. */
  selected: string | null;
  onOpenDay: (date: string) => void;
  /** What's counted, for the tip ("12 things"). */
  unit: [string, string];
  /** A second line for a day's tip, if any (Instagram's export, say). */
  noteFor?: (date: string) => string | null;
};

export function Heatmap({ from, to, counts, selected, onOpenDay, unit, noteFor }: HeatmapProps) {
  const start = fromKey(from);
  const last = Math.round((fromKey(to).getTime() - start.getTime()) / 86_400_000);
  const days = Math.min(counts.length, last + 1);
  const weeks = Math.ceil(days / 7);
  const level = useMemo(() => heatLevels(counts), [counts]);
  const [focus, setFocus] = useState<number | null>(null);
  const [tip, setTip] = useState<TipAt>(null);
  const svg = useRef<SVGSVGElement>(null);

  const dateAt = (i: number) => dayKey(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  const describe = (i: number) => {
    const n = counts[i] ?? 0;
    const d = fromKey(dateAt(i)).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    const note = noteFor?.(dateAt(i));
    return (
      <>
        <span className="sd-chart-tip__title">{n ? `${n.toLocaleString()} ${n === 1 ? unit[0] : unit[1]}` : 'Nothing'}</span>
        <span className="sd-chart-tip__sub">{d}</span>
        {note && <span className="sd-chart-tip__note">{note}</span>}
      </>
    );
  };

  const showTip = (i: number) => {
    const el = svg.current?.querySelector(`[data-i="${i}"]`);
    if (!el) return;
    const r = el.getBoundingClientRect();
    setTip({ x: r.left + r.width / 2, y: r.top, content: describe(i) });
  };

  const months = useMemo(() => {
    const out: { week: number; label: string }[] = [];
    for (let i = 0; i < days; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      if (d.getDate() === 1 || i === 0) {
        const week = Math.floor(i / 7);
        if (i === 0 && d.getDate() > 20) continue; // too little of the first month to name
        out.push({ week, label: d.toLocaleDateString(undefined, { month: 'short' }).toLowerCase() });
      }
    }
    return out;
  }, [from, days]);

  const onKeyDown = (e: KeyboardEvent<SVGSVGElement>) => {
    const step = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7, Home: -days, End: days }[e.key];
    const at = focus ?? Math.max(0, days - 1);
    if (step !== undefined) {
      e.preventDefault();
      const next = Math.max(0, Math.min(days - 1, at + step));
      setFocus(next);
      showTip(next);
    } else if ((e.key === 'Enter' || e.key === ' ') && focus !== null) {
      e.preventDefault();
      onOpenDay(dateAt(focus));
    }
  };

  const width = LEFT + weeks * PITCH;
  const height = 7 * PITCH + BOTTOM;
  return (
    <div className="sd-heatmap">
      <svg
        ref={svg}
        className="sd-heatmap__svg"
        viewBox={`0 0 ${width} ${height}`}
        role="group"
        aria-label={`Activity by day, ${fromKey(from).toLocaleDateString()} to ${fromKey(to).toLocaleDateString()}. Arrow keys move between days; Enter opens one.`}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onFocus={() => focus === null && setFocus(days - 1)}
        onBlur={() => {
          setFocus(null);
          setTip(null);
        }}
        onPointerLeave={() => setTip(null)}
      >
        {DAY_NAMES.map(([row, name]) => (
          <text key={name} className="sd-heatmap__label" x={0} y={row * PITCH + CELL / 2} dominantBaseline="central">
            {name}
          </text>
        ))}
        {months.map((m) => (
          <text key={`${m.week}-${m.label}`} className="sd-heatmap__label" x={LEFT + m.week * PITCH} y={7 * PITCH + 12} dominantBaseline="central">
            {m.label}
          </text>
        ))}
        {Array.from({ length: days }, (_, i) => {
          const date = dateAt(i);
          return (
            <rect
              key={i}
              data-i={i}
              data-date={date}
              className="sd-heatmap__day"
              data-selected={date === selected || undefined}
              data-focus={i === focus || undefined}
              x={LEFT + Math.floor(i / 7) * PITCH}
              y={(i % 7) * PITCH}
              width={CELL}
              height={CELL}
              rx={3}
              style={{ fill: HEAT[level(counts[i] ?? 0)] }}
              onPointerEnter={() => showTip(i)}
              onClick={() => {
                setFocus(i);
                onOpenDay(date);
              }}
            />
          );
        })}
      </svg>
      <ChartTip tip={tip} />
    </div>
  );
}

/** "less ■■■■■ more", as drawn. */
export function HeatLegend() {
  return (
    <div className="sd-heat-legend" aria-hidden="true">
      <span>less</span>
      {HEAT.map((c) => (
        <i key={c} style={{ background: c }} />
      ))}
      <span>more</span>
    </div>
  );
}
