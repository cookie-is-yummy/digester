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
/** How long a run of wheel or trackpad scrolling must pause before it settles on an item, in ms. */
const SETTLE_MS = 140;
/** How quickly it eases to where it's going: the time for most of the way, in ms. */
const EASE_MS = 90;
/** Pictures are loaded for the items this close to the focus. */
const LOAD_AHEAD = REACH + 2;

const KEY_STEPS: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1, PageDown: 3, PageUp: -3 };

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function BoardCarousel({ items, picked, onPick, onDragItem, mark, onExpand, children }: BoardCarouselProps) {
  const root = useRef<HTMLDivElement>(null);
  const stepRef = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLButtonElement | null)[]>([]);
  const count = items.length;
  const totals = useMemo(() => spacingTotals(items.map(thumbShapeOf), true), [items]);
  // Where it is and where it's going, in items (2 is the third in focus).
  const pos = useRef(0);
  const target = useRef(0);
  const frame = useRef(0);
  const settleTimer = useRef(0);
  const [focus, setFocus] = useState(0);
  const focusRef = useRef(0);
  const dragged = useRef(false);
  // While it's pulled down, the items and the bar follow the pointer part of the way (screen px).
  const [pull, setPull] = useState<number | null>(null);
  const onPull = setPull;

  /** One item's worth of movement, in screen px. */
  const step = () => stepRef.current?.getBoundingClientRect().width || 150;
  const clamp = useCallback((x: number) => Math.max(0, Math.min(count - 1, x)), [count]);

  const place = useCallback(() => {
    const p0 = pos.current;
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

  /** Eases towards the target on its own clock until it gets there. */
  const run = useCallback(() => {
    cancelAnimationFrame(frame.current);
    if (reducedMotion()) {
      pos.current = target.current;
      place();
      return;
    }
    let last = performance.now();
    const tick = (now: number) => {
      const k = 1 - Math.exp(-(now - last) / EASE_MS);
      last = now;
      pos.current += (target.current - pos.current) * k;
      if (Math.abs(target.current - pos.current) < 0.002) pos.current = target.current;
      place();
      if (pos.current !== target.current) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }, [place]);

  const goTo = useCallback(
    (i: number) => {
      window.clearTimeout(settleTimer.current);
      target.current = Math.round(clamp(i));
      run();
    },
    [clamp, run],
  );

  // A new list starts at the first; the layout is placed before the first paint.
  useLayoutEffect(() => {
    pos.current = target.current = 0;
    focusRef.current = 0;
    setFocus(0);
    place();
  }, [items, place]);
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      window.clearTimeout(settleTimer.current);
    },
    [],
  );

  // The wheel and trackpads move it sideways (either way they scroll); it settles once they pause.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode === 1 ? 30 : 1);
      target.current = clamp(target.current + d / step());
      run();
      window.clearTimeout(settleTimer.current);
      settleTimer.current = window.setTimeout(() => goTo(target.current), SETTLE_MS);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [clamp, goTo, run]);

  // Dragging the space between the items: sideways moves it, downwards pulls it open.
  const press = useRef<{ id: number; x: number; y: number; from: number; mode: 'undecided' | 'scroll' | 'pull'; grip?: boolean; samples: { x: number; at: number }[] } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button, [role="button"], input, a')) return;
    press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: pos.current, mode: 'undecided', samples: [{ x: e.clientX, at: e.timeStamp }] };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p || e.pointerId !== p.id) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    if (p.mode === 'undecided') {
      if (Math.hypot(dx, dy) < THRESHOLD) return;
      p.mode = dy > Math.abs(dx) ? 'pull' : 'scroll';
      cancelAnimationFrame(frame.current);
      window.clearTimeout(settleTimer.current);
    }
    if (p.mode === 'pull') onPull(Math.max(0, dy));
    else {
      pos.current = target.current = clamp(p.from - dx / step());
      place();
      p.samples.push({ x: e.clientX, at: e.timeStamp });
      while (p.samples.length > 2 && e.timeStamp - p.samples[0].at > 80) p.samples.shift();
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p || e.pointerId !== p.id) return;
    press.current = null;
    if (p.mode === 'undecided' && p.grip) onExpand();
    else if (p.mode === 'pull') {
      onPull(null);
      if (e.clientY - p.y > PULL_OPENS) onExpand();
    } else if (p.mode === 'scroll') {
      // A flick carries on a little in its direction.
      const first = p.samples[0];
      const v = (e.clientX - first.x) / Math.max(1, e.timeStamp - first.at);
      goTo(pos.current - (v * 180) / step());
    }
  };
  const onPointerCancel = () => {
    if (press.current?.mode === 'pull') onPull(null);
    press.current = null;
    goTo(pos.current);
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
          const host = root.current;
          if (!host || e.button !== 0) return;
          press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: pos.current, mode: 'undecided', grip: true, samples: [{ x: e.clientX, at: e.timeStamp }] };
          host.setPointerCapture(e.pointerId);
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
