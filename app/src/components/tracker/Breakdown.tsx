import { useState } from 'react';
import { coloursFor, OTHER } from '../../tracker/colours';
import type { TrackerPart } from '../../tracker/types';
import { ChartTip, tipAbove, type TipAt } from './ChartTip';

/*
 * A breakdown (by platform, by kind of source): one stacked bar, or a pie
 * if the person prefers, with a legend that always names every part and its
 * share. Colours are the app's palette by id (tracker/colours.ts), so a part
 * keeps its colour as filters change. Clicking a part, in the chart or the
 * legend, narrows the page to it; clicking it again lets go. Past six parts,
 * the smallest share "Other", which can't be picked on its own.
 */

const MAX_PARTS = 6;
const REST = '__rest';

export type BreakdownProps = {
  title: string;
  /** Which colour slots to use: 'platform' or 'sourceKind'. */
  kind: string;
  parts: readonly TrackerPart[];
  style: 'bars' | 'pies';
  selected?: string;
  onSelect: (id: string | null) => void;
};

const pct = (n: number, total: number) => `${((n / total) * 100).toFixed(1)}%`;

export function Breakdown({ title, kind, parts, style, selected, onSelect }: BreakdownProps) {
  const [tip, setTip] = useState<TipAt>(null);
  const total = parts.reduce((s, p) => s + p.count, 0);
  const shown: TrackerPart[] =
    parts.length > MAX_PARTS + 1 ? [...parts.slice(0, MAX_PARTS), { id: REST, label: 'Other', count: parts.slice(MAX_PARTS).reduce((s, p) => s + p.count, 0) }] : [...parts];
  const colours = coloursFor(
    kind,
    shown.filter((p) => p.id !== REST).map((p) => p.id),
  );
  const colour = (id: string) => (id === REST ? OTHER : (colours.get(id) ?? OTHER));
  const pick = (id: string) => id !== REST && onSelect(id === selected ? null : id);
  const describe = (p: TrackerPart) => (
    <>
      <span className="sd-chart-tip__title">{p.label}</span>
      <span className="sd-chart-tip__sub">
        {p.count.toLocaleString()} · {pct(p.count, total)}
      </span>
    </>
  );
  const props = (p: TrackerPart) => ({
    'data-faded': (selected && p.id !== selected) || undefined,
    'data-selected': p.id === selected || undefined,
    onPointerLeave: () => setTip(null),
  });

  return (
    <section className={`sd-breakdown sd-breakdown--${style}`} aria-label={title}>
      <h3 className="sd-breakdown__title">{title}</h3>
      {!total ? (
        <p className="sd-tracker__empty">Nothing here with these filters.</p>
      ) : (
        <div className="sd-breakdown__body">
          {style === 'bars' ? (
            <div className="sd-breakdown__bar" aria-hidden="true">
              {shown.map((p) => (
                <span
                  key={p.id}
                  className="sd-breakdown__segment"
                  style={{ flexGrow: p.count, background: colour(p.id) }}
                  data-rest={p.id === REST || undefined}
                  onClick={() => pick(p.id)}
                  onPointerEnter={(e) => setTip(tipAbove(e.currentTarget, describe(p)))}
                  {...props(p)}
                />
              ))}
            </div>
          ) : (
            <Pie
              parts={shown}
              total={total}
              colour={colour}
              onPick={pick}
              onTip={(el, p) => setTip(el && p ? tipAbove(el, describe(p)) : null)}
              faded={(p) => !!selected && p.id !== selected}
            />
          )}
          <ul className="sd-breakdown__legend">
            {shown.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className="sd-breakdown__key"
                  aria-pressed={p.id === selected}
                  disabled={p.id === REST}
                  onClick={() => pick(p.id)}
                  onPointerEnter={(e) => setTip(tipAbove(e.currentTarget.querySelector('i') ?? e.currentTarget, describe(p)))}
                  {...props(p)}
                >
                  <i style={{ background: colour(p.id) }} />
                  <span className="sd-breakdown__label">{p.label}</span>
                  <span className="sd-breakdown__share">{pct(p.count, total)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ChartTip tip={tip} />
    </section>
  );
}

function Pie({
  parts,
  total,
  colour,
  onPick,
  onTip,
  faded,
}: {
  parts: TrackerPart[];
  total: number;
  colour: (id: string) => string;
  onPick: (id: string) => void;
  onTip: (el: Element | null, p?: TrackerPart) => void;
  faded: (p: TrackerPart) => boolean;
}) {
  const R = 50;
  let a = -Math.PI / 2;
  return (
    <svg className="sd-breakdown__pie" viewBox="-52 -52 104 104" aria-hidden="true" onPointerLeave={() => onTip(null)}>
      {parts.map((p) => {
        const sweep = (p.count / total) * Math.PI * 2;
        const [x0, y0] = [Math.cos(a) * R, Math.sin(a) * R];
        a += sweep;
        const [x1, y1] = [Math.cos(a) * R, Math.sin(a) * R];
        const d =
          sweep >= Math.PI * 2 - 1e-6 ? `M0 ${-R}A${R} ${R} 0 1 1 0 ${R}A${R} ${R} 0 1 1 0 ${-R}Z` : `M0 0L${x0} ${y0}A${R} ${R} 0 ${sweep > Math.PI ? 1 : 0} 1 ${x1} ${y1}Z`;
        return (
          <path
            key={p.id}
            className="sd-breakdown__slice"
            d={d}
            style={{ fill: colour(p.id) }}
            data-faded={faded(p) || undefined}
            data-rest={p.id === '__rest' || undefined}
            onClick={() => onPick(p.id)}
            onPointerEnter={(e) => onTip(e.currentTarget, p)}
          />
        );
      })}
    </svg>
  );
}
