import { useEffect, useState, type DragEvent, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CarouselThumb } from '../carousel/CarouselThumb';
import type { EmbedItem } from '../embed/types';
import { DialogCloseGlyph } from '../rules/glyphs';
import { BoardCarousel, PickGlyph } from './BoardCarousel';
import { BoardSheetGrid, SHEET_SIZES, SheetSizeSlider } from './BoardSheet';
import { CollectionGlyph } from './glyphs';
import './BoardResults.css';

/*
 * What a search from the board's prompt found. At the top they hang as the
 * self-scroll's carousel; or they sit in a strip just above the prompt.
 * Pulling the carousel down, double-clicking it, or the strip's expand
 * button, opens all of them on a sheet over the board, to look through and
 * pick from. Click to pick some; drag one, or the ones picked, onto the
 * board. Several dropped together become a collection named for the search.
 * What's already on the board has a green check.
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

const SIZE_KEY = 'sd.board.sheet.size';

function storedSize(): number {
  try {
    const n = Number(localStorage.getItem(SIZE_KEY));
    return n >= SHEET_SIZES.min && n <= SHEET_SIZES.max ? n : SHEET_SIZES.initial;
  } catch {
    return SHEET_SIZES.initial;
  }
}

export function BoardResults({ place, query, total, items, onBoard, onAdd, onPlace, onClose }: BoardResultsProps) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [sheet, setSheet] = useState(false);
  // While something from the sheet is dragged, it fades away so the board can take the drop.
  const [dropping, setDropping] = useState(false);
  const [size, setSize] = useState(storedSize);
  const resize = (v: number) => {
    setSize(v);
    try {
      localStorage.setItem(SIZE_KEY, String(v));
    } catch {
      // kept for this visit only
    }
  };

  // A new search starts with nothing picked, folded up.
  useEffect(() => {
    setPicked(new Set());
    setSheet(false);
  }, [query, items]);

  // Escape folds the sheet back up before anything else on the board hears it.
  useEffect(() => {
    if (!sheet) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setSheet(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [sheet]);

  const pick = (id: string) =>
    setPicked((p) => {
      const next = new Set(p);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const chosen = items.filter((i) => picked.has(i.id));
  const dragItem = (e: DragEvent, item: EmbedItem) => setMediaDrag(e, { query, items: picked.has(item.id) && chosen.length > 1 ? chosen : [item] });
  const mark = (item: EmbedItem) => (onBoard.has(item.url) ? <OnBoardMark /> : null);
  const count = items.length === total ? `${total}` : `${items.length} of ${total.toLocaleString()}`;

  const addButton = (all: boolean) =>
    items.length > 1 || chosen.length ? (
      <button type="button" className="sd-board-results__action" onClick={() => onAdd(chosen.length ? chosen : [...items])}>
        <CollectionGlyph />
        {chosen.length === 1 ? 'Add to the board' : chosen.length ? `Add ${chosen.length} as a collection` : all ? 'Add all as a collection' : 'Add all'}
      </button>
    ) : null;
  const placeButton = (
    <IconButton label={place === 'top' ? 'Show above the prompt' : 'Show at the top'} onClick={() => onPlace(place === 'top' ? 'strip' : 'top')}>
      <PlaceGlyph place={place} />
    </IconButton>
  );
  const closeButton = (
    <IconButton label="Close the results" title="Close (Esc)" small onClick={onClose}>
      <DialogCloseGlyph />
    </IconButton>
  );

  return (
    <>
      <motion.section
        className="sd-board-results"
        data-place={place}
        data-board-control
        aria-label={`Results for “${query}”`}
        aria-hidden={sheet || undefined}
        inert={sheet || undefined}
        initial={{ opacity: 0, y: place === 'top' ? -28 : 12 }}
        animate={{ opacity: sheet ? 0 : 1, y: 0 }}
        exit={{ opacity: 0, y: place === 'top' ? -28 : 12 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {place === 'top' ? (
          <BoardCarousel items={items} picked={picked} onPick={pick} onDragItem={dragItem} mark={mark} onExpand={() => setSheet(true)}>
            <div className="sd-board-results__head" data-bar>
              <span className="sd-board-results__query">{query}</span>
              <span className="sd-board-results__count">{count}</span>
              {addButton(false)}
              <IconButton label="Show them all" title="Show them all (or pull down)" onClick={() => setSheet(true)}>
                <ExpandGlyph />
              </IconButton>
              {placeButton}
              {closeButton}
            </div>
          </BoardCarousel>
        ) : (
          <>
            <header className="sd-board-results__head">
              <span className="sd-board-results__query">{query}</span>
              <span className="sd-board-results__count">{count}</span>
              <span className="sd-board-results__spacer" />
              {addButton(true)}
              <IconButton label="Show them all" onClick={() => setSheet(true)}>
                <ExpandGlyph />
              </IconButton>
              {placeButton}
              {closeButton}
            </header>
            <Items
              items={items}
              picked={picked}
              onPick={pick}
              onAdd={(item) => onAdd([item])}
              onDragItem={dragItem}
              mark={mark}
              onWheel={(e) => {
                const row = e.currentTarget;
                if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) row.scrollLeft += e.deltaY;
              }}
            />
          </>
        )}
      </motion.section>

      <AnimatePresence>
        {sheet && (
          <motion.section
            key="sheet"
            className="sd-board-sheet"
            data-board-control
            data-dropping={dropping || undefined}
            role="dialog"
            aria-label={`All results for “${query}”`}
            initial={{ opacity: 0, y: place === 'top' ? -24 : 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: place === 'top' ? -24 : 24 }}
            transition={{ duration: 0.24, ease: 'easeOut' }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <header className="sd-board-results__head">
              <span className="sd-board-results__query">{query}</span>
              <span className="sd-board-results__count">{count}</span>
              <span className="sd-board-results__spacer" />
              <SheetSizeSlider value={size} onChange={resize} />
              {chosen.length > 0 && (
                <button type="button" className="sd-board-results__link" onClick={() => setPicked(new Set())}>
                  Clear
                </button>
              )}
              {addButton(true)}
              <IconButton label={place === 'top' ? 'Back to the carousel' : 'Back to the strip'} title={`${place === 'top' ? 'Back to the carousel' : 'Back to the strip'} (Esc)`} onClick={() => setSheet(false)}>
                <CollapseGlyph />
              </IconButton>
              {closeButton}
            </header>
            <BoardSheetGrid
              items={items}
              size={size}
              picked={picked}
              onPick={pick}
              onAdd={(item) => onAdd([item])}
              onDragItem={(e, item) => {
                dragItem(e, item);
                // After the drag has taken its picture of the item.
                window.setTimeout(() => setDropping(true), 0);
              }}
              onDragEnd={() => setDropping(false)}
              mark={mark}
            />
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}

/** The strip's row of results, which scrolls sideways. */
function Items({
  items,
  picked,
  onPick,
  onAdd,
  onDragItem,
  mark,
  onWheel,
}: {
  items: readonly EmbedItem[];
  picked: ReadonlySet<string>;
  onPick: (id: string) => void;
  onAdd: (item: EmbedItem) => void;
  onDragItem: (e: DragEvent, item: EmbedItem) => void;
  mark: (item: EmbedItem) => ReactNode;
  onWheel?: (e: React.WheelEvent<HTMLUListElement>) => void;
}) {
  return (
    <ul className="sd-board-results__items sd-scroll" onWheel={onWheel}>
      {items.map((item) => (
        <li key={item.id} className="sd-board-results__cell">
          <button
            type="button"
            className="sd-board-results__item"
            draggable
            data-picked={picked.has(item.id) || undefined}
            aria-pressed={picked.has(item.id)}
            title={`${item.title}\nClick to pick, drag onto the board, double-click to add`}
            onClick={() => onPick(item.id)}
            onDoubleClick={() => onAdd(item)}
            onDragStart={(e) => onDragItem(e, item)}
          >
            <CarouselThumb item={item} />
            <span className="sd-board-results__check" aria-hidden="true">
              <PickGlyph />
            </span>
            {mark(item)}
          </button>
        </li>
      ))}
    </ul>
  );
}

function IconButton({ label, title, small, onClick, children }: { label: string; title?: string; small?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="sd-board-results__icon" data-small={small || undefined} aria-label={label} title={title ?? label} onClick={onClick}>
      {children}
    </button>
  );
}

/** Already on the board: a small green check at the bottom right. */
function OnBoardMark() {
  return (
    <span className="sd-board-results__on" role="img" aria-label="On the board" title="On the board">
      <svg viewBox="0 0 12 12" aria-hidden="true">
        <path d="M3 6.3l2 2 4-4.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

/** Where the results show: a bar at the top, or one just above the prompt. Shows where they'd go. */
function PlaceGlyph({ place }: { place: ResultsPlace }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="2" y="2" width="12" height="12" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
      {place === 'top' ? <rect x="4.5" y="8.6" width="7" height="2.4" rx="1" fill="currentColor" /> : <rect x="4.5" y="4.6" width="7" height="2.4" rx="1" fill="currentColor" />}
    </svg>
  );
}

/** Open out to show them all. */
function ExpandGlyph() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M9.5 2.75h3.75V6.5M6.5 13.25H2.75V9.5M13.25 2.75L9 7M2.75 13.25L7 9" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Fold back in. */
function CollapseGlyph() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M13 7H9V3M3 9h4v4M9 7l4.25-4.25M7 9l-4.25 4.25" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
