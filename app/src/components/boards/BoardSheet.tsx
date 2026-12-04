import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from 'react';
import { chromeRem } from '../../styles/scale';
import { CarouselThumb, thumbShapeOf } from '../carousel/CarouselThumb';
import { THUMB_SIZES } from '../carousel/layout';
import type { EmbedItem } from '../embed/types';
import { PickGlyph } from './BoardCarousel';

/*
 * All of a search's results, on the sheet over the board: in rows that each
 * fill the sheet's width (the last row may stop short), every thumbnail in a
 * row the same height and true to its shape, so nothing leaves a gap at the
 * end of a row. The slider sets how tall the rows aim to be.
 */

/** How tall the rows aim to be, in design px: the slider's range and where it starts. */
export const SHEET_SIZES = { min: 72, max: 220, initial: 120 } as const;
/** Between the items in a row, in design px. */
const GAP = 18;

type Row = { height: number; items: { item: EmbedItem; width: number }[] };

/** Lays the items out in rows `width` wide that aim for `height`, both in screen px: each full row is scaled to fit exactly. */
function justify(items: readonly EmbedItem[], width: number, height: number, gap: number): Row[] {
  const aspect = (item: EmbedItem) => {
    const s = THUMB_SIZES[thumbShapeOf(item)];
    return s.width / s.height;
  };
  const rows: Row[] = [];
  let row: EmbedItem[] = [];
  let sum = 0;
  const close = (members: EmbedItem[], h: number) => rows.push({ height: h, items: members.map((item) => ({ item, width: aspect(item) * h })) });
  for (const item of items) {
    const a = aspect(item);
    row.push(item);
    sum += a;
    if (sum * height + gap * (row.length - 1) < width) continue;
    // Full: fit it with this item, or without it if that comes nearer the height aimed for.
    const withIt = (width - gap * (row.length - 1)) / sum;
    const withoutIt = row.length > 1 ? (width - gap * (row.length - 2)) / (sum - a) : Infinity;
    if (Math.abs(Math.log(withIt / height)) <= Math.abs(Math.log(withoutIt / height))) {
      close(row, withIt);
      row = [];
      sum = 0;
    } else {
      close(row.slice(0, -1), withoutIt);
      row = [item];
      sum = a;
    }
  }
  if (row.length) close(row, Math.min(height, (width - gap * (row.length - 1)) / sum));
  return rows;
}

export type BoardSheetGridProps = {
  items: readonly EmbedItem[];
  /** How tall the rows aim to be, in design px. */
  size: number;
  picked: ReadonlySet<string>;
  onPick: (id: string) => void;
  onAdd: (item: EmbedItem) => void;
  onDragItem: (e: DragEvent, item: EmbedItem) => void;
  onDragEnd: () => void;
  mark: (item: EmbedItem) => ReactNode;
};

export function BoardSheetGrid({ items, size, picked, onPick, onAdd, onDragItem, onDragEnd, mark }: BoardSheetGridProps) {
  const box = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  // The rows' width in screen px, and one design px in screen px (the chrome's scale).
  const [measure, setMeasure] = useState({ width: 0, px: 1 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => {
      const cs = getComputedStyle(el);
      setMeasure({ width: el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), px: (probe.current?.getBoundingClientRect().width ?? 100) / 100 });
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const rows = useMemo(() => (measure.width ? justify(items, measure.width - 1, size * measure.px, GAP * measure.px) : []), [items, measure, size]);

  return (
    <div ref={box} className="sd-board-sheet__rows">
      <span ref={probe} className="sd-board-sheet__probe" style={{ width: chromeRem(100) }} aria-hidden="true" />
      {rows.map((row, r) => (
        <ul key={r} className="sd-board-sheet__row" style={{ gap: GAP * measure.px }}>
          {row.items.map(({ item, width }) => {
            const design = THUMB_SIZES[thumbShapeOf(item)];
            return (
              <li key={item.id} className="sd-board-sheet__cell" style={{ width }}>
                <button
                  type="button"
                  className="sd-board-results__item"
                  draggable
                  data-picked={picked.has(item.id) || undefined}
                  aria-pressed={picked.has(item.id)}
                  title={`${item.title}\nClick to pick, drag onto the board, double-click to add`}
                  style={{ width, height: row.height, borderRadius: (design.radius * row.height) / design.height }}
                  onClick={() => onPick(item.id)}
                  onDoubleClick={() => onAdd(item)}
                  onDragStart={(e) => onDragItem(e, item)}
                  onDragEnd={onDragEnd}
                >
                  <span className="sd-board-sheet__thumb" style={{ zoom: row.height / (design.height * measure.px) } as CSSProperties}>
                    <CarouselThumb item={item} />
                  </span>
                  <span className="sd-board-results__check" aria-hidden="true">
                    <PickGlyph />
                  </span>
                  {mark(item)}
                </button>
                <span className="sd-board-results__title">{item.title}</span>
              </li>
            );
          })}
        </ul>
      ))}
    </div>
  );
}

/** The slider that sets how large the sheet's items are. */
export function SheetSizeSlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <label className="sd-board-sheet__size" title="Item size">
      <SizeGlyph small />
      <input
        type="range"
        min={SHEET_SIZES.min}
        max={SHEET_SIZES.max}
        step={1}
        value={value}
        aria-label="Item size"
        style={{ '--sd-range-fill': `${((value - SHEET_SIZES.min) / (SHEET_SIZES.max - SHEET_SIZES.min)) * 100}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <SizeGlyph />
    </label>
  );
}

function SizeGlyph({ small = false }: { small?: boolean }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" data-small={small || undefined}>
      {small ? (
        <rect x="5" y="5" width="6" height="6" rx="1.4" fill="none" stroke="currentColor" strokeWidth="1.4" />
      ) : (
        <rect x="2.5" y="2.5" width="11" height="11" rx="2.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
      )}
    </svg>
  );
}
