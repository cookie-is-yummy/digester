import { useMemo, useRef, useState } from 'react';
import type { BarColour } from '../../tracker/settings';
import { fromKey } from '../../tracker/stats';
import type { TrackerBar, TrackerFilters, TrackerAction, TrackerStore, TrackerTrends, TrendPeriod } from '../../tracker/types';
import { useTrackerTrends } from '../../tracker/useTracker';
import { BarsChart } from './BarsChart';
import { ChartTip, type TipAt } from './ChartTip';
import { hoursLabel, ticks, useWidth } from './chartScale';

/*
 * Advanced stats: how things changed over the person's whole history, in
 * the spirit of Monkeytype's stats page. Its own period (all time by
 * default), the page's filters. Counted in things, or in estimated time.
 *
 * - Over time: a dot per day, with 7- and 30-day averages and "most in a day
 *   so far" as a step, each shown or hidden from its toggle (which is also its
 *   legend). One axis: things and time are never drawn against each other.
 * - The change a month (a straight line through the days), and against the
 *   same span before.
 * - Big numbers, month by month (split by source when bars are), how busy
 *   days are, and year by year.
 */

const PERIODS: { id: TrendPeriod; label: string; days?: number }[] = [
  { id: 'last_month', label: 'Last month', days: 30 },
  { id: 'last_3_months', label: 'Last 3 months', days: 91 },
  { id: 'last_12_months', label: 'Last 12 months', days: 365 },
  { id: 'all', label: 'All time' },
];

type Metric = 'count' | 'minutes';
type Line = 'days' | 'avg7' | 'avg30' | 'record';

/** The over-time chart's series: their names and how they're drawn, light to dark. */
const LINES: { id: Line; label: string; colour: string }[] = [
  { id: 'days', label: 'Each day', colour: 'var(--sd-chart-days)' },
  { id: 'avg7', label: '7-day average', colour: 'var(--sd-chart-avg7)' },
  { id: 'avg30', label: '30-day average', colour: 'var(--sd-chart-avg30)' },
  { id: 'record', label: 'Most in a day so far', colour: 'var(--sd-chart-other)' },
];

const DAY = 86_400_000;
const dayAt = (from: string, i: number) => new Date(fromKey(from).getTime() + i * DAY + 3_600_000);
const fmt = (metric: Metric, v: number, digits = 0) => (metric === 'minutes' ? hoursLabel(v) : v.toLocaleString(undefined, { maximumFractionDigits: digits }));
const perDay = (metric: Metric, v: number) => (metric === 'minutes' ? `${hoursLabel(v)} a day` : `${v.toLocaleString(undefined, { maximumFractionDigits: 1 })} a day`);

/** Trailing average over up to `n` days. */
function moving(values: readonly number[], n: number): number[] {
  let sum = 0;
  return values.map((v, i) => {
    sum += v - (i >= n ? values[i - n] : 0);
    return sum / Math.min(i + 1, n);
  });
}

/** The slope of a straight line through the values, per step. */
function slope(values: readonly number[]): number {
  const n = values.length;
  if (n < 2) return 0;
  const mx = (n - 1) / 2;
  const my = values.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  values.forEach((v, i) => {
    num += (i - mx) * (v - my);
    den += (i - mx) ** 2;
  });
  return den ? num / den : 0;
}

export type AdvancedStatsProps = {
  store: TrackerStore;
  action: TrackerAction;
  filters: TrackerFilters;
  colourBy: BarColour;
  /** Changes when the page's stats do, so the trends follow a source being added. */
  version: unknown;
};

export function AdvancedStats({ store, action, filters, colourBy, version }: AdvancedStatsProps) {
  const [period, setPeriod] = useState<TrendPeriod>('all');
  const [metric, setMetric] = useState<Metric>('count');
  const { trends, error } = useTrackerTrends(store, { period, action, filters }, version);

  return (
    <div className="sd-advanced">
      <div className="sd-advanced__bar">
        <div className="sd-segmented sd-advanced__periods" role="radiogroup" aria-label="Period">
          {PERIODS.map((p) => (
            <button key={p.id} type="button" role="radio" className="sd-segmented__option" aria-checked={p.id === period} onClick={() => setPeriod(p.id)}>
              {p.label}
            </button>
          ))}
        </div>
        <div className="sd-segmented" role="radiogroup" aria-label="Count">
          <button type="button" role="radio" className="sd-segmented__option" aria-checked={metric === 'count'} onClick={() => setMetric('count')}>
            Things
          </button>
          <button
            type="button"
            role="radio"
            className="sd-segmented__option"
            aria-checked={metric === 'minutes'}
            onClick={() => setMetric('minutes')}
            title="Estimated from what kind of media each thing was"
          >
            Time (est.)
          </button>
        </div>
      </div>
      {error && !trends ? (
        <p className="sd-tracker__empty">Couldn’t load the trends: {error}</p>
      ) : !trends ? (
        <p className="sd-tracker__pending">Working out your trends…</p>
      ) : (
        <TrendsBody trends={trends} metric={metric} colourBy={colourBy} periodDays={PERIODS.find((p) => p.id === period)!.days} />
      )}
    </div>
  );
}

function TrendsBody({ trends, metric, colourBy, periodDays }: { trends: TrackerTrends; metric: Metric; colourBy: BarColour; periodDays?: number }) {
  const values = useMemo(() => trends.daily.map((d) => d[metric]), [trends, metric]);
  const total = values.reduce((a, b) => a + b, 0);
  const days = values.length;
  const active = trends.daily.filter((d) => d.count).length;
  const last30 = values.slice(-30);
  const perMonth = slope(values) * 30;
  const busiestMonth = trends.months.reduce<TrackerTrends['months'][number] | null>((m, x) => (!m || x[metric] > m[metric] ? x : m), null);
  const max = Math.max(0, ...values);
  const prev = trends.previous ? trends.previous[metric] : null;
  const change = prev ? (total - prev) / prev : null;
  const monthName = (m: string, long = false) =>
    new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1).toLocaleDateString(undefined, { month: long ? 'long' : 'short', ...(long ? { year: 'numeric' } : {}) });

  const monthBars: TrackerBar[] = trends.months.map((m, i) => ({
    id: m.month,
    label: m.month.endsWith('-01') || i === 0 ? `${monthName(m.month)} ’${m.month.slice(2, 4)}` : trends.months.length > 24 ? '' : monthName(m.month).toLowerCase(),
    // Time in whole hours, so the axis reads in hours.
    count: metric === 'minutes' ? Math.round(m.minutes / 60) : m.count,
    split: m.split,
  }));
  const histogramBars: TrackerBar[] = trends.histogram.map((h) => ({ id: h.label, label: h.label, count: h.days, split: { platform: [], sourceKind: [] } }));
  const busiestYear = Math.max(1, ...trends.years.map((y) => y[metric] / y.days));

  return (
    <>
      <OverTime from={trends.from} values={values} metric={metric} />
      <p className="sd-advanced__change">
        <span>
          Trend: <b>{Math.abs(perMonth) < (metric === 'minutes' ? 1 : 0.05) ? 'about the same' : `${perMonth > 0 ? '+' : '−'}${perDay(metric, Math.abs(perMonth))}`}</b>
          {Math.abs(perMonth) < (metric === 'minutes' ? 1 : 0.05) ? '' : ' each month'}
        </span>
        {change !== null && periodDays && (
          <span>
            {Math.abs(change) < 0.02 ? 'About the same as' : change > 0 ? `Up ${Math.round(change * 100)}% on` : `Down ${Math.round(-change * 100)}% on`} the {periodDays} days
            before
          </span>
        )}
      </p>

      <ul className="sd-bignums">
        <BigNum label={metric === 'minutes' ? 'Time, estimated' : 'In this period'} value={metric === 'minutes' ? `~${hoursLabel(total)}` : total.toLocaleString()} />
        <BigNum label="Average a day" value={perDay(metric, total / Math.max(1, days)).replace(' a day', '')} />
        {days > 30 ? (
          <BigNum label="Average a day, last 30 days" value={perDay(metric, last30.reduce((a, b) => a + b, 0) / 30).replace(' a day', '')} />
        ) : (
          <BigNum label="Average on a day with anything" value={perDay(metric, total / Math.max(1, active)).replace(' a day', '')} />
        )}
        <BigNum label="Most in a day" value={fmt(metric, max)} />
        <BigNum label="Days with anything" value={active.toLocaleString()} sub={`${Math.round((active / Math.max(1, days)) * 100)}% of ${days.toLocaleString()} days`} />
        <BigNum
          label="Busiest month"
          value={busiestMonth && busiestMonth[metric] ? monthName(busiestMonth.month, true) : '–'}
          sub={busiestMonth && busiestMonth[metric] ? fmt(metric, busiestMonth[metric]) : undefined}
          small
        />
      </ul>

      {trends.months.length > 1 && (
        <section className="sd-advanced__part" aria-label="Month by month">
          <h3 className="sd-tracker__subtitle">Month by month</h3>
          <BarsChart
            bars={monthBars}
            colourBy={metric === 'count' ? colourBy : 'none'}
            axisName={metric === 'minutes' ? 'hours (est.)' : '# of media'}
            valueLabel={metric === 'minutes' ? (n) => `~${n.toLocaleString()}h` : undefined}
            slant={false}
            all
            describe={(b) => monthName(b.id, true)}
          />
        </section>
      )}

      <div className="sd-advanced__pair">
        <section className="sd-advanced__part" aria-label="How busy your days are">
          <h3 className="sd-tracker__subtitle">How busy your days are</h3>
          <BarsChart bars={histogramBars} colourBy="none" axisName="days" slant={false} all describe={(b) => `${b.label} a day`} />
        </section>
        <section className="sd-advanced__part" aria-label="Year by year">
          <h3 className="sd-tracker__subtitle">Year by year</h3>
          <ol className="sd-years">
            {trends.years.map((y, i) => {
              const before = trends.years[i - 1];
              const rate = y[metric] / y.days;
              const prevRate = before ? before[metric] / before.days : 0;
              const partial =
                y.days < 365
                  ? i === trends.years.length - 1
                    ? 'so far'
                    : `from ${dayAt(trends.from, 0).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`
                  : null;
              return (
                <li key={y.year} className="sd-year">
                  <span className="sd-year__name">
                    {y.year}
                    {partial && <small>{partial}</small>}
                  </span>
                  <span className="sd-year__track" aria-hidden="true">
                    <i style={{ width: `${(rate / busiestYear) * 100}%` }} />
                  </span>
                  <span className="sd-year__value">{metric === 'minutes' ? `~${hoursLabel(y.minutes)}` : y.count.toLocaleString()}</span>
                  <span className="sd-year__rate">{perDay(metric, rate)}</span>
                  <span className="sd-year__change">{before && prevRate ? `${rate >= prevRate ? '+' : '−'}${Math.round(Math.abs(rate / prevRate - 1) * 100)}% a day` : ''}</span>
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </>
  );
}

function BigNum({ label, value, sub, small }: { label: string; value: string; sub?: string; small?: boolean }) {
  return (
    <li className="sd-bignum" data-small={small || undefined}>
      <span className="sd-bignum__label">{label}</span>
      <span className="sd-bignum__value">{value}</span>
      {sub && <span className="sd-bignum__sub">{sub}</span>}
    </li>
  );
}

const PAD = { left: 44, right: 12, top: 10, bottom: 26 };
const HEIGHT = 260;

/** The over-time chart, drawn to its box's width. */
function OverTime({ from, values, metric }: { from: string; values: readonly number[]; metric: Metric }) {
  const [box, width] = useWidth<HTMLDivElement>();
  const svg = useRef<SVGSVGElement>(null);
  const [shown, setShown] = useState<Record<Line, boolean>>({ days: true, avg7: true, avg30: true, record: true });
  const [hover, setHover] = useState<number | null>(null);
  const [tip, setTip] = useState<TipAt>(null);
  const series = useMemo(() => {
    let best = 0;
    return { avg7: moving(values, 7), avg30: moving(values, 30), record: values.map((v) => (best = Math.max(best, v))) };
  }, [values]);

  const n = values.length;
  const visibleMax = Math.max(1, ...(shown.days || shown.record ? values : []), ...(shown.avg7 ? series.avg7 : []), ...(shown.avg30 ? series.avg30 : []));
  // Time past an hour and a half steps in whole hours.
  const hourly = metric === 'minutes' && visibleMax > 90;
  const axis = hourly ? ticks(visibleMax / 60).map((h) => h * 60) : ticks(visibleMax);
  const top = axis[axis.length - 1] || 1;
  const plotW = Math.max(10, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (n > 1 ? (i / (n - 1)) * plotW : plotW / 2);
  const y = (v: number) => PAD.top + (1 - v / top) * plotH;
  const path = (vals: readonly number[], step = false) =>
    vals
      .map((v, i) => {
        if (i === 0) return `M${x(0)} ${y(v)}`;
        return step ? `H${x(i)}V${y(v)}` : `L${x(i)} ${y(v)}`;
      })
      .join('');

  // Month (or quarter, or week) labels along the bottom.
  const labels: { i: number; text: string }[] = [];
  for (let i = 0; i < n; i++) {
    const d = dayAt(from, i);
    if (n <= 45) {
      if (i % 7 === 0) labels.push({ i, text: d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) });
    } else if (d.getDate() === 1) {
      const m = d.getMonth();
      if (n > 400 && m % 3 !== 0) continue;
      labels.push({ i, text: m === 0 ? String(d.getFullYear()) : d.toLocaleDateString(undefined, { month: 'short' }).toLowerCase() });
    }
  }
  const axisLabel = (v: number) => (metric === 'count' || v === 0 ? v.toLocaleString() : hourly ? `${v / 60}h` : `${v}m`);

  const onMove = (clientX: number) => {
    const r = svg.current?.getBoundingClientRect();
    if (!r || n < 1) return;
    const i = Math.max(0, Math.min(n - 1, Math.round(((clientX - r.left - PAD.left) / plotW) * (n - 1))));
    setHover(i);
    const d = dayAt(from, i).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    setTip({
      x: r.left + x(i),
      y: r.top + y(Math.max(values[i], series.avg7[i], series.avg30[i])) - 4,
      content: (
        <>
          <span className="sd-chart-tip__title">{d}</span>
          <span className="sd-chart-tip__rows">
            {LINES.filter((l) => shown[l.id]).map((l) => (
              <span key={l.id} className="sd-chart-tip__row">
                <i style={{ background: l.colour }} />
                {l.label}
                <b>{fmt(metric, l.id === 'days' ? values[i] : series[l.id][i], 1)}</b>
              </span>
            ))}
          </span>
        </>
      ),
    });
  };

  return (
    <div className="sd-overtime">
      <div ref={box} className="sd-overtime__box">
        {width > 0 && (
          <svg
            ref={svg}
            className="sd-overtime__svg"
            width={width}
            height={HEIGHT}
            role="img"
            aria-label={`Over time, ${metric === 'minutes' ? 'estimated time' : 'how many things'} each day`}
            onPointerMove={(e) => onMove(e.clientX)}
            onPointerLeave={() => {
              setHover(null);
              setTip(null);
            }}
          >
            {axis.map((v) => (
              <g key={v}>
                <line className="sd-overtime__grid" x1={PAD.left} x2={PAD.left + plotW} y1={y(v)} y2={y(v)} />
                <text className="sd-overtime__label" x={PAD.left - 8} y={y(v)} textAnchor="end" dominantBaseline="central">
                  {axisLabel(v)}
                </text>
              </g>
            ))}
            {labels.map((l) => (
              <text key={l.i} className="sd-overtime__label" x={x(l.i)} y={HEIGHT - 8} textAnchor="middle">
                {l.text}
              </text>
            ))}
            {shown.record && <path className="sd-overtime__line" d={path(series.record, true)} style={{ stroke: LINES[3].colour }} strokeWidth={1.5} strokeDasharray="4 3" />}
            {shown.days && <g style={{ fill: LINES[0].colour }}>{values.map((v, i) => (v ? <circle key={i} cx={x(i)} cy={y(v)} r={n > 200 ? 1.7 : 2.4} /> : null))}</g>}
            {shown.avg7 && <path className="sd-overtime__line" d={path(series.avg7)} style={{ stroke: LINES[1].colour }} strokeWidth={1.5} />}
            {shown.avg30 && <path className="sd-overtime__line" d={path(series.avg30)} style={{ stroke: LINES[2].colour }} strokeWidth={2.2} />}
            {hover !== null && (
              <g>
                <line className="sd-overtime__cross" x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH} />
                {shown.avg30 && <circle cx={x(hover)} cy={y(series.avg30[hover])} r={3.5} style={{ fill: LINES[2].colour }} stroke="var(--sd-bg)" strokeWidth={2} />}
              </g>
            )}
          </svg>
        )}
      </div>
      <div className="sd-overtime__toggles" role="group" aria-label="Lines">
        {LINES.map((l) => (
          <button key={l.id} type="button" className="sd-toggle" aria-pressed={shown[l.id]} onClick={() => setShown((s) => ({ ...s, [l.id]: !s[l.id] }))}>
            <i style={{ background: l.colour }} data-dashed={l.id === 'record' || undefined} />
            {l.label}
          </button>
        ))}
      </div>
      <ChartTip tip={tip} />
    </div>
  );
}
