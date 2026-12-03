import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type KeyboardEvent, type ReactNode } from 'react';
import { CarouselThumb, thumbShapeOf } from '../carousel/CarouselThumb';
import { extraOffset, placeAt, REACH, spacingTotals } from '../carousel/layout';
import type { EmbedItem } from '../embed/types';
import './BoardCarousel.css';

/*
 * The board's search results as the self-scroll's carousel, turned to hang
 * from the top: the item in focus sits flat in the middle, nearest the board,
 * and the others curve away up and out to either side, turned, faded and
 * blurred more the further they are from it (carousel/layout.ts, laid
 * sideways). The wheel, a trackpad, dragging the space between them and the
 * arrow keys move it, and it always comes to rest on one item.
 *
 * Clicking another item brings it into focus; clicking the one in focus picks
 * it. Any item can be dragged onto the board. Dragging the carousel down, or
 * double-clicking it, opens all of them (`onExpand`).
 */

export type BoardCarouselProps = {
  items: readonly EmbedItem[];
  picked: ReadonlySet<string>;
  onPick: (id: string) => void;
  /** Starts a drag of this item (with the others picked, if it's one of them). */
  onDragItem: (e: DragEvent, item: EmbedItem) => void;
  /** What marks an item already on the board. */
  mark: (item: EmbedItem) => ReactNode;
  onExpand: () => void;
  /** Under the carousel: the search, the count and what can be done with them. */
  children?: ReactNode;
};

/** How far a pull has to go to open everything, in screen px. */
const PULL_OPENS = 64;
/** How far the pointer moves before a press becomes a drag, in screen px. */
const THRESHOLD = 5;
/** Up-and-down wheel turns are moved sideways by hand; once they pause this long (ms) it settles on an item. */
const SETTLE_MS = 180;
/** Wheel events further apart than this (ms) start a new gesture. */
const GESTURE_GAP_MS = 160;
/** A gesture's way (sideways, or up and down) is decided once it has moved this far, in px. */
const DECIDE_PX = 8;
/** Settling after up-and-down wheeling goes on to the next item once it's this far towards it, in items. */
const ONWARD = 0.15;
/** How far ahead a flick carries, in ms of its speed at release. */
const THROW = 180;
/** Pictures are loaded for the items this close to the focus. */
const LOAD_AHEAD = REACH + 2;

const KEY_STEPS: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1, PageDown: 3, PageUp: -3 };

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/*
 * The scrolling is the browser's own, sideways, snapped to each item (as the
 * self-scroll's is, upright), so a trackpad's swipe carries on and settles as
 * it does everywhere else. Only what the browser doesn't do is done by hand:
 * an up-and-down wheel moves it sideways, and the mouse can drag it. Both
 * turn snapping off while they move it and settle on an item after.
 */
export function BoardCarousel({ items, picked, onPick, onDragItem, mark, onExpand, children }: BoardCarouselProps) {
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stepRef = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLButtonElement | null)[]>([]);
  const count = items.length;
  const totals = useMemo(() => spacingTotals(items.map(thumbShapeOf), true), [items]);
  const [focus, setFocus] = useState(0);
  const focusRef = useRef(0);
  const dragged = useRef(false);
  const settleTimer = useRef(0);
  // While it's pulled down, the items and the bar follow the pointer part of the way (screen px).
  const [pull, setPull] = useState<number | null>(null);

  /** One item's worth of scrolling, in screen px. */
  const step = () => stepRef.current?.getBoundingClientRect().width || 120;
  const clamp = useCallback((x: number) => Math.max(0, Math.min(count - 1, x)), [count]);

  const place = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const p0 = el.scrollLeft / step();
    cards.current.forEach((card, i) => {
      if (!card) return;
      const t = i - p0;
      const hidden = Math.abs(t) > REACH;
      card.style.visibility = hidden ? 'hidden' : '';
      if (hidden) return;
      const p = placeAt(t);
      // Laid sideways: down the list is to the right, and away from the focus is up.
      card.style.setProperty('--x', (p.y + extraOffset(totals, i, p0)).toFixed(2));
      card.style.setProperty('--y', (-p.x).toFixed(2));
      card.style.setProperty('--r', p.rotate.toFixed(2));
      card.style.setProperty('--s', p.scale.toFixed(4));
      card.style.setProperty('--o', p.opacity.toFixed(3));
      card.style.setProperty('--sd-thumb-wash', p.wash.toFixed(3));
      card.style.setProperty('--sd-thumb-blur', p.blur.toFixed(2));
      card.style.zIndex = String(100 - Math.round(Math.abs(t) * 10));
    });
    const nearest = Math.round(clamp(p0));
    if (nearest !== focusRef.current) {
      focusRef.current = nearest;
      setFocus(nearest);
    }
  }, [clamp, totals]);

  /** Snapping back on, once a hand-made move has settled. */
  const resnap = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const done = () => {
      delete el.dataset.free;
      el.removeEventListener('scrollend', done);
    };
    el.addEventListener('scrollend', done);
    window.setTimeout(done, 700);
  }, []);

  const goTo = useCallback(
    (i: number) => {
      const el = scroller.current;
      if (!el) return;
      window.clearTimeout(settleTimer.current);
      const left = Math.round(clamp(i)) * step();
      if (Math.abs(el.scrollLeft - left) < 0.5) {
        delete el.dataset.free;
        return;
      }
      el.scrollTo({ left, behavior: reducedMotion() ? 'auto' : 'smooth' });
      if (el.dataset.free !== undefined) resnap();
    },
    [clamp, resnap],
  );

  // A new list starts at the first; placed before the first paint, and again when the size changes (the step is in rem).
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    el.scrollLeft = 0;
    focusRef.current = 0;
    setFocus(0);
    place();
    const observer = new ResizeObserver(() => {
      el.scrollLeft = focusRef.current * step();
      place();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [items, place]);
  useEffect(() => () => window.clearTimeout(settleTimer.current), []);

  // Sideways swipes are the browser's. An up-and-down wheel is moved sideways here, unsnapped, and settles once it pauses:
  // on to the next item if it went some way towards it, so a pause mid-swipe never pulls it back. Each gesture keeps to
  // the way it started (a sideways swipe's first events can lean up or down), decided once it has moved a few px.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let direction = 0;
    let last = 0;
    let axis: 'x' | 'y' | null = null;
    let lean = { x: 0, y: 0 };
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return;
      if (e.timeStamp - last > GESTURE_GAP_MS) {
        axis = null;
        lean = { x: 0, y: 0 };
      }
      last = e.timeStamp;
      if (axis === null) {
        lean = { x: lean.x + Math.abs(e.deltaX), y: lean.y + Math.abs(e.deltaY) };
        // A mouse wheel's notch decides at once; a trackpad's first small events wait.
        if (lean.x + lean.y >= DECIDE_PX || e.deltaMode !== 0) axis = lean.y > 2 * lean.x ? 'y' : 'x';
      }
      if (axis === 'x') return;
      e.preventDefault();
      if (axis === null) return;
      const d = e.deltaY * (e.deltaMode === 1 ? 30 : 1);
      if (!d) return;
      direction = Math.sign(d);
      el.dataset.free = '';
      el.scrollLeft += d;
      window.clearTimeout(settleTimer.current);
      settleTimer.current = window.setTimeout(() => {
        const at = el.scrollLeft / step();
        const base = Math.floor(at);
        const frac = at - base;
        goTo(direction > 0 ? (frac > ONWARD ? base + 1 : base) : frac < 1 - ONWARD ? base : base + 1);
      }, SETTLE_MS);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [goTo]);

  // Dragging the space between the items: sideways moves it, downwards pulls it open.
  const press = useRef<{ id: number; x: number; y: number; from: number; mode: 'undecided' | 'scroll' | 'pull'; grip?: boolean; samples: { x: number; at: number }[] } | null>(
    null,
  );
  const begin = (e: React.PointerEvent, grip = false) => {
    const el = scroller.current;
    if (!el || !root.current) return;
    press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: el.scrollLeft, mode: 'undecided', grip, samples: [{ x: e.clientX, at: e.timeStamp }] };
    root.current.setPointerCapture(e.pointerId);
  };
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button, [role="button"], input, a')) return;
    begin(e);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const p = press.current;
    const el = scroller.current;
    if (!p || !el || e.pointerId !== p.id) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    if (p.mode === 'undecided') {
      if (Math.hypot(dx, dy) < THRESHOLD) return;
      p.mode = dy > Math.abs(dx) ? 'pull' : 'scroll';
      window.clearTimeout(settleTimer.current);
      if (p.mode === 'scroll') el.dataset.free = '';
    }
    if (p.mode === 'pull') setPull(Math.max(0, dy));
    else {
      el.scrollLeft = p.from - dx;
      p.samples.push({ x: e.clientX, at: e.timeStamp });
      while (p.samples.length > 2 && e.timeStamp - p.samples[0].at > 80) p.samples.shift();
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const p = press.current;
    const el = scroller.current;
    if (!p || !el || e.pointerId !== p.id) return;
    press.current = null;
    if (p.mode === 'undecided' && p.grip) onExpand();
    else if (p.mode === 'pull') {
      setPull(null);
      if (e.clientY - p.y > PULL_OPENS) onExpand();
    } else if (p.mode === 'scroll') {
      // A flick carries on a little in its direction.
      const first = p.samples[0];
      const v = (e.clientX - first.x) / Math.max(1, e.timeStamp - first.at);
      goTo((el.scrollLeft - v * THROW) / step());
    }
  };
  const onPointerCancel = () => {
    const p = press.current;
    press.current = null;
    if (p?.mode === 'pull') setPull(null);
    if (p?.mode === 'scroll' && scroller.current) goTo(scroller.current.scrollLeft / step());
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const by = e.key === 'Home' ? -count : e.key === 'End' ? count : KEY_STEPS[e.key];
    if (by === undefined) return;
    e.preventDefault();
    const next = Math.round(clamp(focusRef.current + by));
    goTo(next);
    cards.current[next]?.focus({ preventScroll: true });
  };

  return (
    <div
      ref={root}
      className="sd-board-carousel"
      data-pulling={pull !== null || undefined}
      style={{ '--sd-bc-pull': `${Math.min(56, (pull ?? 0) * 0.45)}px` } as CSSProperties}
      role="region"
      aria-roledescription="carousel"
      aria-label="Results"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onDoubleClick={(e) => {
        if (!(e.target as HTMLElement).closest('.sd-board-carousel__bar')) onExpand();
      }}
    >
      <div ref={stepRef} className="sd-board-carousel__step" aria-hidden="true" />
      <div className="sd-board-carousel__glow" aria-hidden="true" />
      <div ref={scroller} className="sd-board-carousel__scroller" onScroll={place}>
        <div className="sd-board-carousel__stage">
          <div className="sd-board-carousel__cards" onKeyDown={onKeyDown}>
            {items.map((item, i) => (
              <button
                key={item.id}
                ref={(el) => {
                  cards.current[i] = el;
                }}
                type="button"
                className="sd-board-carousel__card"
                draggable
                data-picked={picked.has(item.id) || undefined}
                aria-current={i === focus || undefined}
                aria-pressed={i === focus ? picked.has(item.id) : undefined}
                aria-label={`${item.title} (${i + 1} of ${count})`}
                title={i === focus ? `${item.title}\nClick to pick, drag onto the board` : item.title}
                tabIndex={i === focus ? 0 : -1}
                onClick={() => {
                  if (dragged.current) return;
                  if (i === focusRef.current) onPick(item.id);
                  else goTo(i);
                }}
                onDragStart={(e) => {
                  dragged.current = true;
                  onDragItem(e, item);
                }}
                onDragEnd={() => {
                  window.setTimeout(() => (dragged.current = false), 0);
                }}
              >
                {Math.abs(i - focus) <= LOAD_AHEAD ? <CarouselThumb item={item} /> : <span className="sd-board-carousel__placeholder" />}
                <span className="sd-board-results__check" aria-hidden="true">
                  <PickGlyph />
                </span>
                {mark(item)}
              </button>
            ))}
          </div>
        </div>
        {items.map((item, i) => (
          <div key={item.id} className="sd-board-carousel__snap" style={{ '--i': i } as CSSProperties} />
        ))}
        <div className="sd-board-carousel__track" style={{ '--n': Math.max(0, count - 1) } as CSSProperties} />
      </div>
      <div className="sd-board-carousel__bar">{children}</div>
      <div
        className="sd-board-carousel__pull"
        role="button"
        tabIndex={0}
        aria-label="Show them all"
        title="Pull down, or double-click, to show them all"
        onClick={onExpand}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onExpand();
          }
        }}
        onPointerDown={(e) => {
          // A press on the grip pulls too: hand it to the carousel's own drag.
          e.stopPropagation();
          if (e.button === 0) begin(e, true);
        }}
      >
        <span className="sd-board-carousel__grip" />
      </div>
    </div>
  );
}

export function PickGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
