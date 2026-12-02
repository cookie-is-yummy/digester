import { useEffect, useRef, useState, type DragEvent } from 'react';
import { motion } from 'motion/react';
import { CarouselThumb } from '../carousel/CarouselThumb';
import type { EmbedItem } from '../embed/types';
import { DialogCloseGlyph } from '../rules/glyphs';
import { CollectionGlyph } from './glyphs';
import './BoardResults.css';

/*
 * What a search from the board's prompt found. From the top, they drop down
 * as a row (a carousel to scroll through), which pulls down into a grid; or
 * they sit in a strip just above the prompt. Click to pick some; drag one,
 * or the ones picked, onto the board. Several dropped together become a
 * collection named for the search.
 */

export type ResultsPlace = 'top' | 'strip';

/** What's carried when results are dragged out: the search and the items. */
export const MEDIA_DRAG = 'application/x-sd-media';
export type MediaDrag = { query?: string; items: EmbedItem[] };

/** Puts media being dragged on the drag: for the board, and as links for anywhere else. */
export function setMediaDrag(e: DragEvent, drag: MediaDrag) {
  e.dataTransfer.effectAllowed = 'copy';
  e.dataTransfer.setData(MEDIA_DRAG, JSON.stringify(drag));
  e.dataTransfer.setData('text/uri-list', drag.items.map((i) => i.url).join('\n'));
  e.dataTransfer.setData('text/plain', drag.items.map((i) => i.url).join('\n'));
}

/** Media dropped from the results (or the browser), checked: only items with a web link. */
export function readMediaDrag(data: DataTransfer): MediaDrag | null {
  const raw = data.getData(MEDIA_DRAG);
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as { query?: unknown; items?: unknown };
    const items = (Array.isArray(o.items) ? o.items : []).filter(
      (i): i is EmbedItem =>
        !!i && typeof i === 'object' && typeof (i as EmbedItem).url === 'string' && /^https?:\/\//.test((i as EmbedItem).url) && typeof (i as EmbedItem).title === 'string',
    );
    return items.length ? { query: typeof o.query === 'string' ? o.query : undefined, items } : null;
  } catch {
    return null;
  }
}

export type BoardResultsProps = {
  place: ResultsPlace;
  query: string;
  total: number;
  items: readonly EmbedItem[];
  /** Links already on the board: their results are marked. */
  onBoard: ReadonlySet<string>;
  /** Puts these on the board, in the middle of the view: one as itself, several as a collection. */
  onAdd: (items: EmbedItem[]) => void;
  onPlace: (place: ResultsPlace) => void;
  onClose: () => void;
};

export function BoardResults({ place, query, total, items, onBoard, onAdd, onPlace, onClose }: BoardResultsProps) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [grid, setGrid] = useState(false);
  const [pull, setPull] = useState<number | null>(null);
  const pullFrom = useRef(0);
  const row = useRef<HTMLUListElement>(null);

  // A new search starts with nothing picked, as a row.
  useEffect(() => {
    setPicked(new Set());
    setGrid(false);
  }, [query, items]);

  const pick = (id: string) =>
    setPicked((p) => {
      const next = new Set(p);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const chosen = items.filter((i) => picked.has(i.id));
  const isGrid = place === 'top' && grid;

  // The wheel scrolls the row sideways.
  const onWheel = (e: React.WheelEvent) => {
    if (isGrid || !row.current || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    row.current.scrollLeft += e.deltaY;
  };

  return (
    <motion.section
      className="sd-board-results"
      data-place={place}
      data-grid={isGrid || undefined}
      data-board-control
      aria-label={`Results for “${query}”`}
      initial={{ opacity: 0, y: place === 'top' ? -28 : 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: place === 'top' ? -28 : 12 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header className="sd-board-results__head">
        <span className="sd-board-results__query">{query}</span>
        <span className="sd-board-results__count">{items.length === total ? `${total}` : `${items.length} of ${total.toLocaleString()}`}</span>
        <span className="sd-board-results__spacer" />
        {items.length > 1 && (
          <button type="button" className="sd-board-results__action" onClick={() => onAdd(chosen.length ? chosen : [...items])}>
            <CollectionGlyph />
            {chosen.length === 1 ? 'Add to the board' : chosen.length ? `Add ${chosen.length} as a collection` : 'Add all as a collection'}
          </button>
        )}
        <button
          type="button"
          className="sd-board-results__icon"
          aria-label={place === 'top' ? 'Show above the prompt' : 'Show at the top'}
          title={place === 'top' ? 'Show above the prompt' : 'Show at the top'}
          onClick={() => onPlace(place === 'top' ? 'strip' : 'top')}
        >
          <PlaceGlyph place={place} />
        </button>
        <button type="button" className="sd-board-results__icon" aria-label="Close the results" title="Close (Esc)" onClick={onClose}>
          <DialogCloseGlyph />
        </button>
      </header>

      <ul ref={row} className="sd-board-results__items" onWheel={onWheel} style={pull !== null && !isGrid ? { paddingBottom: Math.max(0, pull) * 0.4 } : undefined}>
        {items.map((item) => (
          <li key={item.id} className="sd-board-results__cell">
            <button
              type="button"
              className="sd-board-results__item"
              draggable
              data-picked={picked.has(item.id) || undefined}
              data-on-board={onBoard.has(item.url) || undefined}
              aria-pressed={picked.has(item.id)}
              title={`${item.title}\nClick to pick, drag onto the board, double-click to add`}
              onClick={() => pick(item.id)}
              onDoubleClick={() => onAdd([item])}
              onDragStart={(e) =>
                setMediaDrag(e, {
                  query,
                  items: picked.has(item.id) && chosen.length > 1 ? chosen : [item],
                })
              }
            >
              <CarouselThumb item={item} />
              <span className="sd-board-results__check" aria-hidden="true">
                <CheckGlyph />
              </span>
              {onBoard.has(item.url) && <span className="sd-board-results__badge">On the board</span>}
            </button>
            <span className="sd-board-results__title">{item.title}</span>
          </li>
        ))}
      </ul>

      {place === 'top' && (
        <div
          className="sd-board-results__pull"
          role="button"
          tabIndex={0}
          aria-label={isGrid ? 'Fold into a row' : 'Pull down into a grid'}
          title={isGrid ? 'Fold into a row' : 'Pull down into a grid'}
          data-pulling={pull !== null || undefined}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            pullFrom.current = e.clientY;
            setPull(0);
          }}
          onPointerMove={(e) => pull !== null && setPull(e.clientY - pullFrom.current)}
          onPointerUp={() => {
            const d = pull ?? 0;
            setPull(null);
            if (Math.abs(d) < 4) setGrid((g) => !g);
            else if (d > 40) setGrid(true);
            else if (d < -40) setGrid(false);
          }}
          onPointerCancel={() => setPull(null)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setGrid((g) => !g);
            }
          }}
        >
          <span className="sd-board-results__grip" />
        </div>
      )}
    </motion.section>
  );
}

function CheckGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Where the results show: a bar at the top, or one just above the prompt. Shows where they'd go. */
function PlaceGlyph({ place }: { place: ResultsPlace }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="2" y="2" width="12" height="12" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
      {place === 'top' ? <rect x="4.5" y="8.6" width="7" height="2.4" rx="1" fill="currentColor" /> : <rect x="4.5" y="4.6" width="7" height="2.4" rx="1" fill="currentColor" />}
    </svg>
  );
}
