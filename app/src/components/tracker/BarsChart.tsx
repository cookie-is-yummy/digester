import { useMemo, useState } from 'react';
import { stackSeries, type StackSeries } from '../../tracker/colours';
import type { BarColour } from '../../tracker/settings';
import type { TrackerBar, TrackerTrend } from '../../tracker/types';
import { ChartTip, tipAbove, type TipAt } from './ChartTip';
import { ticks } from './chartScale';

/*
 * A column chart (topics, channels, weekdays, hours), as history.svg draws
 * topics: a count up the side, names under the columns (slanted when they're
 * long), the first seventeen with "…more" for the rest. Rising, fading and
 * new are marked over their columns. In one colour by default; split by
 * platform or kind of source when the options say so, with a legend. Clicking
 * a column narrows the page to it (the others fade), and clicking it again
 * lets go.
 */

const SHOWN = 17;
/** The plot's height in px (--sd-bars-plot), to tell when a split bar is too short for gaps between its parts. */
const PLOT_PX = 170;
const TREND: Record<TrackerTrend, { mark: string; words: string } | null> = {
  new: { mark: 'new', words: 'New in the last three months' },
  rising: { mark: '↑', words: 'More of it in the last three months than the three before' },
  fading: { mark: '↓', words: 'Less of it in the last three months than the three before' },
  steady: null,
};

export type BarsChartProps = {
  bars: readonly TrackerBar[];
  selected?: string;
  /** Clicking a column filters by it; without this, columns only show their tip. */
  onSelect?: (id: string | null) => void;
  colourBy: BarColour;
  /** Up the side ("# of media"). */
  axisName?: string;
  /** Slant the names (long ones); short ones (hours, weekdays) sit straight. */
  slant?: boolean;
  /** Show every bar at once (weekdays, hours). */
  all?: boolean;
  /** Names a bar for screen readers and the tip ("Mon" → "Mondays"). */
  describe?: (bar: TrackerBar) => string;
  /** How a bar's value reads in its tip ("~32h"); plain counts by default. */
  valueLabel?: (n: number) => string;
};

export function BarsChart({
  bars,
  selected,
  onSelect,
  colourBy,
  axisName = '# of media',
  slant = true,
  all: showAll = false,
  describe = (b) => b.label,
  valueLabel = (n) => n.toLocaleString(),
}: BarsChartProps) {
  const [more, setMore] = useState(false);
  const [tip, setTip] = useState<TipAt>(null);
  const stack = useMemo(
    () =>
      colourBy === 'none'
        ? null
        : stackSeries(
            colourBy,
            bars.map((b) => b.split[colourBy]),
          ),
    [bars, colourBy],
  );

  if (!bars.length || !bars.some((b) => b.count)) return <p className="sd-tracker__empty">Nothing here with these filters.</p>;
  const shown = showAll || more ? bars : bars.slice(0, SHOWN);
  const axis = ticks(Math.max(...bars.map((b) => b.count)));
  const top = axis[axis.length - 1] || 1;

  /** A bar's segments, bottom up, in the series' order. */
  const segments = (b: TrackerBar): { s: StackSeries; count: number }[] => {
    if (!stack || colourBy === 'none') return [];
    const by = new Map<string, number>();
    for (const p of b.split[colourBy]) by.set(stack.seriesOf(p.id), (by.get(stack.seriesOf(p.id)) ?? 0) + p.count);
    return stack.series.map((s) => ({ s, count: by.get(s.id) ?? 0 })).filter((x) => x.count);
  };

  const tipFor = (b: TrackerBar) => {
    const trend = b.trend ? TREND[b.trend] : null;
    const segs = segments(b).sort((x, y) => y.count - x.count);
    return (
      <>
        <span className="sd-chart-tip__title">
          {describe(b)} · {valueLabel(b.count)}
        </span>
        {segs.length > 0 && (
          <span className="sd-chart-tip__rows">
            {segs.slice(0, 4).map((x) => (
              <span key={x.s.id} className="sd-chart-tip__row">
                <i style={{ background: x.s.colour }} />
                {x.s.label}
                <b>{x.count.toLocaleString()}</b>
              </span>
            ))}
          </span>
        )}
        {b.trend !== undefined && <span className="sd-chart-tip__sub">{trend ? trend.words : 'About as much as before'}</span>}
      </>
    );
  };

  return (
    <div className="sd-bars" data-slant={slant || undefined}>
      <div className="sd-bars__axis" aria-hidden="true">
        <span className="sd-bars__axis-name">{axisName}</span>
        {axis.map((v) => (
          <span key={v} className="sd-bars__tick" style={{ bottom: `${(v / top) * 100}%` }}>
            {v.toLocaleString()}
          </span>
        ))}
      </div>
      <div className="sd-bars__plot" onPointerLeave={() => setTip(null)}>
        <div className="sd-bars__grid" aria-hidden="true">
          {axis.map((v) => (
            <i key={v} style={{ bottom: `${(v / top) * 100}%` }} />
          ))}
        </div>
        <ul className="sd-bars__columns" data-selecting={selected !== undefined ? '' : undefined} data-stacked={stack ? '' : undefined}>
          {shown.map((b) => {
            const trend = b.trend ? TREND[b.trend] : null;
            const on = b.id === selected;
            const height = `${b.count ? Math.max(0.6, (b.count / top) * 100) : 0}%`;
            const parts = stack ? segments(b) : [];
            // Too short for a 2px gap per part: the parts sit flush.
            const thin = parts.length > 1 && (b.count / top) * PLOT_PX < parts.length * 6;
            return (
              <li key={b.id} className="sd-bars__column">
                <button
                  type="button"
                  className="sd-bars__button"
                  aria-pressed={onSelect ? on : undefined}
                  aria-label={`${describe(b)}: ${valueLabel(b.count)}${trend ? `, ${b.trend}` : ''}`}
                  data-selected={on || undefined}
                  data-static={onSelect ? undefined : ''}
                  disabled={onSelect && !b.count && !on}
                  onClick={onSelect ? () => onSelect(on ? null : b.id) : undefined}
                  onPointerEnter={(e) => setTip(tipAbove(e.currentTarget.querySelector('.sd-bars__bar') ?? e.currentTarget, tipFor(b)))}
                  onFocus={(e) => setTip(tipAbove(e.currentTarget.querySelector('.sd-bars__bar') ?? e.currentTarget, tipFor(b)))}
                  onBlur={() => setTip(null)}
                >
                  <span className="sd-bars__track">
                    <span className="sd-bars__bar" style={{ height }} data-thin={thin || undefined}>
                      {parts.map((x) => (
                        <span key={x.s.id} className="sd-bars__segment" style={{ flexGrow: x.count, background: x.s.colour }} />
                      ))}
                      {trend && <span className={`sd-bars__trend sd-bars__trend--${b.trend}`}>{trend.mark}</span>}
                    </span>
                  </span>
                  <span className="sd-bars__name">
                    <span>{b.label}</span>
                  </span>
                </button>
              </li>
            );
          })}
          {!showAll && bars.length > SHOWN && (
            <li className="sd-bars__column sd-bars__column--more">
              <button type="button" className="sd-bars__more" onClick={() => setMore((a) => !a)}>
                {more ? 'fewer' : `…${bars.length - SHOWN} more`}
              </button>
            </li>
          )}
        </ul>
      </div>
      {stack && <StackLegend series={stack.series} />}
      <ChartTip tip={tip} />
    </div>
  );
}

/** The legend for bars split by source: every series, named. */
export function StackLegend({ series }: { series: readonly StackSeries[] }) {
  return (
    <ul className="sd-stack-legend" aria-label="Colours">
      {series.map((s) => (
        <li key={s.id}>
          <i style={{ background: s.colour }} />
          {s.label}
        </li>
      ))}
    </ul>
  );
}
