import { useState } from 'react';
import type { Section, TrackerTopic, TrackerTrend } from '../../tracker/types';
import { ChartTip, tipAbove, type TipAt } from './ChartTip';

/*
 * Topics as columns, biggest first, as in history.svg: "# of media" up the
 * side, names slanted underneath, the first seventeen with "…more" for the
 * rest. Rising, fading and new topics are marked over their columns. One
 * series, so one colour; clicking a column narrows the page to that topic
 * (the others fade), and clicking it again lets go.
 */

const SHOWN = 17;
const TREND: Record<TrackerTrend, { mark: string; words: string } | null> = {
  new: { mark: 'new', words: 'New in the last three months' },
  rising: { mark: '↑', words: 'More of it in the last three months than the three before' },
  fading: { mark: '↓', words: 'Less of it in the last three months than the three before' },
  steady: null,
};

/** Round numbers for the axis, from 0 to just over the biggest: three to five steps of 1, 2, 2.5 or 5 × 10ⁿ, whichever wastes least room. */
function ticks(max: number): number[] {
  if (max <= 0) return [0, 1];
  const p = 10 ** Math.floor(Math.log10(max));
  const steps = [0.1, 0.2, 0.25, 0.5, 1, 2].map((m) => m * p).filter((s) => s >= 1);
  const fits = steps.filter((s) => Math.ceil(max / s) >= 3 && Math.ceil(max / s) <= 5);
  const step = (fits.length ? fits : steps).reduce((best, s) => (Math.ceil(max / s) * s < Math.ceil(max / best) * best ? s : best));
  const out: number[] = [];
  for (let v = 0; v < max + step; v += step) out.push(v);
  return out;
}

export type TopicsChartProps = {
  topics: Section<TrackerTopic[]>;
  selected?: string;
  onSelect: (id: string | null) => void;
};

export function TopicsChart({ topics, selected, onSelect }: TopicsChartProps) {
  const [all, setAll] = useState(false);
  const [tip, setTip] = useState<TipAt>(null);

  if (topics.status === 'pending')
    return (
      <div className="sd-topics sd-topics--pending" aria-busy="true">
        <div className="sd-topics__ghosts" aria-hidden="true">
          {[92, 80, 66, 58, 51, 44, 36, 30, 22, 17, 12, 9].map((h, i) => (
            <i key={i} style={{ height: `${h}%` }} />
          ))}
        </div>
        <p className="sd-tracker__pending">{topics.reason}</p>
      </div>
    );

  const list = topics.data;
  if (!list.length) return <p className="sd-tracker__empty">Nothing here with these filters.</p>;
  const shown = all ? list : list.slice(0, SHOWN);
  const axis = ticks(Math.max(...list.map((t) => t.count)));
  const top = axis[axis.length - 1] || 1;

  return (
    <div className="sd-topics">
      <div className="sd-topics__axis" aria-hidden="true">
        <span className="sd-topics__axis-name"># of media</span>
        {axis.map((v) => (
          <span key={v} className="sd-topics__tick" style={{ bottom: `${(v / top) * 100}%` }}>
            {v.toLocaleString()}
          </span>
        ))}
      </div>
      <div className="sd-topics__plot" onPointerLeave={() => setTip(null)}>
        <div className="sd-topics__grid" aria-hidden="true">
          {axis.map((v) => (
            <i key={v} style={{ bottom: `${(v / top) * 100}%` }} />
          ))}
        </div>
        <ul className="sd-topics__columns" data-selecting={selected ? '' : undefined}>
          {shown.map((t) => {
            const trend = TREND[t.trend];
            const on = t.id === selected;
            return (
              <li key={t.id} className="sd-topics__column">
                <button
                  type="button"
                  className="sd-topics__button"
                  aria-pressed={on}
                  aria-label={`${t.name}: ${t.count.toLocaleString()}${trend ? `, ${t.trend}` : ''}`}
                  data-selected={on || undefined}
                  onClick={() => onSelect(on ? null : t.id)}
                  onPointerEnter={(e) =>
                    setTip(
                      tipAbove(
                        e.currentTarget.querySelector('.sd-topics__bar') ?? e.currentTarget,
                        <>
                          <span className="sd-chart-tip__title">
                            {t.name} · {t.count.toLocaleString()}
                          </span>
                          <span className="sd-chart-tip__sub">{trend ? trend.words : 'About as much as before'}</span>
                        </>,
                      ),
                    )
                  }
                  onFocus={(e) =>
                    setTip(
                      tipAbove(
                        e.currentTarget.querySelector('.sd-topics__bar') ?? e.currentTarget,
                        <span className="sd-chart-tip__title">
                          {t.name} · {t.count.toLocaleString()}
                        </span>,
                      ),
                    )
                  }
                  onBlur={() => setTip(null)}
                >
                  <span className="sd-topics__track">
                    <span className="sd-topics__bar" style={{ height: `${Math.max(0.6, (t.count / top) * 100)}%` }}>
                      {trend && <span className={`sd-topics__trend sd-topics__trend--${t.trend}`}>{trend.mark}</span>}
                    </span>
                  </span>
                  <span className="sd-topics__name">
                    <span>{t.name}</span>
                  </span>
                </button>
              </li>
            );
          })}
          {list.length > SHOWN && (
            <li className="sd-topics__column sd-topics__column--more">
              <button type="button" className="sd-topics__more" onClick={() => setAll((a) => !a)}>
                {all ? 'fewer' : `…${list.length - SHOWN} more`}
              </button>
            </li>
          )}
        </ul>
      </div>
      <ChartTip tip={tip} />
    </div>
  );
}
