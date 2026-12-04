import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from 'react';
import type { EmbedItem } from '../embed/types';
import { CarouselThumb, SkeletonThumb, thumbShapeOf } from './CarouselThumb';
import { extraOffset, placeAt, REACH, spacingTotals, type ThumbShape } from './layout';
import { itemNear, slotsOf } from './slots';
import { useDragToScroll } from './useDragToScroll';
import './MediaCarousel.css';

/** Steering the carousel from outside, beyond the `index` prop. */
export type MediaCarouselHandle = {
  /**
   * Glides to an item and settles on it with a little bounce: past it, then
   * back, as when something scrolled too far springs back. For sending the
   * person back from the stop past the end.
   */
  bounceTo: (index: number) => void;
};

export type MediaCarouselProps = {
  items: readonly EmbedItem[];
  /**
   * One more stop past the last item, with no thumbnail of its own: the
   * thumbnails carry on up and the focus is left empty, for something the
   * view shows there (FeedViewer's end prompt). It is the last stop.
   * 'loading': more are being found, and skeleton thumbnails carry the
   * wheel on past the last item, where the new ones will come in.
   */
  end?: boolean | 'loading';
  /**
   * An empty stop before each of these items (by index), as past the end:
   * where one search's results end and the next one's begin, for something
   * the view shows there. Stops, not items, are what `index`,
   * `onIndexChange`, `onPosition` and `bounceTo` count, the empty ones
   * among them; without breaks the two are the same.
   */
  breaks?: readonly number[];
  /** The stop to start on (default the first). */
  startAt?: number;
  handleRef?: Ref<MediaCarouselHandle>;
  /** The item in focus, if the parent steers it; the carousel starts on the first. */
  index?: number;
  /** Called whenever another item settles into focus: once the scrolling comes to rest, not for each item passed on the way. */
  onIndexChange?: (index: number) => void;
  /**
   * Called on every frame of scrolling with where it is, in items (2 is the
   * third item in focus, 2.5 halfway to the fourth), so what's beside it can
   * move with it.
   */
  onPosition?: (position: number) => void;
  /** Called on every bit of scrolling, so the parent can tell when it has come to rest. */
  onActivity?: () => void;
  /** The item in focus was clicked (or Enter pressed on it). */
  onOpen?: (item: EmbedItem, index: number) => void;
  /**
   * What fills the space left of the carousel, usually the item in focus.
   * It is inside the carousel's scrolling, so scrolling over it (even over a
   * site's player) moves the carousel. With it, the carousel fills its box
   * and docks against the right edge; without it, it is just the carousel.
   */
  children?: ReactNode;
  /** Eased out of focus (shifted right and blurred), while the person watches; hovering, scrolling or the keyboard brings it back. */
  resting?: boolean;
  /** Names the carousel for screen readers. */
  label?: string;
  /** A narrower rail, for a page with no player beside it (the session history). */
  narrow?: boolean;
};

/** Pictures are loaded for the items this close to the focus. */
const LOAD_AHEAD = REACH + 2;

/** How many skeleton thumbnails stand past the last item while more are found. */
const SKELETONS = 2;

/** Without a scrollend event, the scrolling has come to rest after this long (ms) without moving. */
const REST_MS = 150;

/** How long the bounce back takes (ms), and how far past it goes (easeOutBack's overshoot: 2.2 goes about 14% of the way past). */
const BOUNCE_MS = 760;
const OVERSHOOT = 2.2;

/** Eases out past the end and back: 0 to 1, going a little over 1 on the way. */
function easeOutBack(u: number): number {
  const v = u - 1;
  return 1 + (OVERSHOOT + 1) * v * v * v + OVERSHOOT * v * v;
}

/** Keys that move the focus, and by how far. */
const KEY_STEPS: Record<string, number> = {
  ArrowDown: 1,
  ArrowRight: 1,
  ArrowUp: -1,
  ArrowLeft: -1,
  PageDown: 3,
  PageUp: -3,
};

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * The self-feed's results as a wheel of thumbnails, as in
 * selffeedcarousell.svg: the item in focus sits flat at the left, and the
 * others curve away down and up to the right, turned, faded and blurred more
 * the further they are from it, over a warm glow whose centre lies past the
 * carousel's right edge.
 *
 * It scrolls (wheel, trackpad, touch, dragging the thumbnails with the
 * mouse, the arrow keys) and always comes to rest with one item in focus.
 * Scrolling is the browser's own, snapped to each item; the thumbnails are
 * placed from the scroll position on every frame (layout.ts), so they follow
 * the finger. Clicking another item brings it into focus; clicking the one
 * in focus opens it.
 */
export function MediaCarousel({ items, end = false, breaks, startAt = 0, handleRef, index, onIndexChange, onPosition, onActivity, onOpen, children, resting = false, label = 'Results', narrow = false }: MediaCarouselProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const stepRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLElement | null)[]>([]);
  const breaksKey = breaks?.join(',') ?? '';
  const slots = useMemo(() => slotsOf(items.length, breaks), [items.length, breaksKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const { slotOf, itemAt } = slots;
  const [focus, setFocus] = useState(startAt);
  const focusRef = useRef(startAt);
  /** The last index reported through onIndexChange, so the echo of it in `index` isn't taken as steering. */
  const reportedRef = useRef(startAt);
  /** The item in focus, by id, so it stays in focus when the list changes around it. */
  const focusedId = useRef<string | undefined>(items[itemAt[startAt] ?? -1]?.id);
  /** The ids already shown, to tell which items are new when the list changes. */
  const shownIds = useRef<ReadonlySet<string> | null>(null);
  const count = items.length;
  /** Places to stop at: each item, and the end if there is one. */
  const stops = itemAt.length + (end ? 1 : 0);
  /** Skeleton thumbnails past the last item while more are found. */
  const skeletons = end === 'loading' ? SKELETONS : 0;
  // Spacing by stop: an empty one is spaced as a landscape video would be.
  const totals = useMemo(() => spacingTotals(itemAt.map((i): ThumbShape => (i === null ? 'landscape' : thumbShapeOf(items[i])))), [items, itemAt]);
  const fill = children !== undefined;

  /** One item's height of scrolling, in screen px. */
  const step = useCallback(() => stepRef.current?.getBoundingClientRect().height || 1, []);

  /** Places every thumbnail for the current scroll position. */
  const place = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const position = scroller.scrollTop / step();
    onPosition?.(position);
    cardRefs.current.forEach((card, i) => {
      if (!card) return;
      // The skeletons past the last item (indexed after the items) stand at the stops past the last.
      const slot = i < count ? slotOf[i] : itemAt.length + (i - count);
      if (slot === undefined) return;
      const t = slot - position;
      const hidden = Math.abs(t) > REACH;
      card.style.visibility = hidden ? 'hidden' : '';
      if (hidden) return;
      const p = placeAt(t);
      card.style.setProperty('--x', p.x.toFixed(2));
      card.style.setProperty('--y', (p.y + extraOffset(totals, slot, position)).toFixed(2));
      card.style.setProperty('--r', p.rotate.toFixed(2));
      card.style.setProperty('--s', p.scale.toFixed(4));
      card.style.setProperty('--o', p.opacity.toFixed(3));
      card.style.setProperty('--sd-thumb-wash', p.wash.toFixed(3));
      card.style.setProperty('--sd-thumb-blur', p.blur.toFixed(2));
    });
    const nearest = Math.min(stops - 1, Math.max(0, Math.round(position)));
    if (nearest !== focusRef.current) {
      focusRef.current = nearest;
      focusedId.current = items[itemAt[nearest] ?? -1]?.id;
      setFocus(nearest);
    }
  }, [count, itemAt, items, onPosition, slotOf, step, stops, totals]);

  /** Tells the parent which item is in focus, once the scrolling has come to rest. */
  const restTimer = useRef(0);
  const report = useCallback(() => {
    window.clearTimeout(restTimer.current);
    // Mid-drag: the browser's scrollend comes after each move of a drag, so
    // the items passed aren't at rest. The drag ends in a scroll that reports.
    if (dragging.current.active) return;
    if (focusRef.current === reportedRef.current) return;
    reportedRef.current = focusRef.current;
    onIndexChange?.(focusRef.current);
  }, [onIndexChange]);

  const onScroll = () => {
    place();
    onActivity?.();
    // Browsers without scrollend: rest is a moment without scrolling.
    window.clearTimeout(restTimer.current);
    restTimer.current = window.setTimeout(report, REST_MS);
  };

  useEffect(() => {
    const scroller = scrollerRef.current;
    scroller?.addEventListener('scrollend', report);
    return () => {
      scroller?.removeEventListener('scrollend', report);
      window.clearTimeout(restTimer.current);
    };
  }, [report]);

  const scrollToIndex = useCallback(
    (i: number, smooth = true) => {
      const scroller = scrollerRef.current;
      if (!scroller) return;
      const target = Math.min(stops - 1, Math.max(0, i));
      scroller.scrollTo({ top: target * step(), behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto' });
    },
    [stops, step],
  );

  // The bounce: a glide on its own clock, with snapping off so the overshoot shows. Scrolling or pressing stops it.
  const glide = useRef(0);
  const bounceTo = useCallback(
    (i: number) => {
      const scroller = scrollerRef.current;
      if (!scroller) return;
      const target = Math.min(stops - 1, Math.max(0, i)) * step();
      cancelAnimationFrame(glide.current);
      if (prefersReducedMotion()) {
        scroller.scrollTop = target;
        return;
      }
      const from = scroller.scrollTop;
      const start = performance.now();
      const stop = () => {
        cancelAnimationFrame(glide.current);
        delete scroller.dataset.gliding;
        scroller.removeEventListener('wheel', stop);
        scroller.removeEventListener('pointerdown', stop);
        scroller.removeEventListener('touchstart', stop);
      };
      scroller.dataset.gliding = '';
      scroller.addEventListener('wheel', stop, { passive: true });
      scroller.addEventListener('pointerdown', stop);
      scroller.addEventListener('touchstart', stop, { passive: true });
      const frame = (now: number) => {
        const u = Math.min(1, (now - start) / BOUNCE_MS);
        scroller.scrollTop = from + (target - from) * easeOutBack(u);
        if (u < 1) glide.current = requestAnimationFrame(frame);
        else stop();
      };
      glide.current = requestAnimationFrame(frame);
    },
    [stops, step],
  );
  useImperativeHandle(handleRef, () => ({ bounceTo }), [bounceTo]);

  // Only the thumbnails can be dragged: the space beside them holds players to click and drag in.
  const dragging = useDragToScroll(scrollerRef, step, scrollToIndex, '.sd-carousel__rail');

  // Place the thumbnails before the first paint, and again whenever the size changes (the step is in rem).
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    scroller.scrollTop = focusRef.current * step();
    place();
    const observer = new ResizeObserver(() => {
      scroller.scrollTop = focusRef.current * step();
      place();
    });
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [place, step]);

  // Steered from outside: a new index, not one this carousel just reported while passing through it.
  useEffect(() => {
    if (index === undefined || index === reportedRef.current) return;
    reportedRef.current = index;
    if (index !== focusRef.current) scrollToIndex(index);
  }, [index, scrollToIndex]);

  // The list changed (results added, or a new list): stay on the same item if
  // it's still there, wherever it now is, or else on one that exists. Items
  // that weren't there before come in with a fade (data-arriving).
  const arriving = useMemo(() => {
    const before = shownIds.current;
    return before ? new Set(items.filter((item) => !before.has(item.id)).map((item) => item.id)) : new Set<string>();
  }, [items]);
  useLayoutEffect(() => {
    shownIds.current = new Set(items.map((item) => item.id));
    const scroller = scrollerRef.current;
    const kept = items.findIndex((item) => item.id === focusedId.current);
    // On an empty stop (past the end, or between searches), the same stop: what's added there takes its place.
    const target = kept !== -1 ? slotOf[kept] : Math.min(focusRef.current, Math.max(0, stops - 1));
    focusedId.current = items[itemAt[target] ?? -1]?.id;
    if (!scroller || target === focusRef.current) return;
    focusRef.current = target;
    reportedRef.current = target;
    setFocus(target);
    scroller.scrollTop = target * step();
    place();
    onIndexChange?.(target);
  }, [items, itemAt, onIndexChange, place, slotOf, step, stops]);

  const moveBy = useCallback(
    (delta: number, focusCard: boolean) => {
      const next = Math.min(stops - 1, Math.max(0, focusRef.current + delta));
      scrollToIndex(next);
      if (focusCard) cardRefs.current[itemNear(slots, next)]?.focus({ preventScroll: true });
    },
    [slots, stops, scrollToIndex],
  );

  /** The last item's stop: End goes there, not to the stop past it. */
  const lastSlot = slotOf[count - 1] ?? 0;
  const stepFor = (key: string): number | null => {
    if (key === 'Home') return -focusRef.current;
    if (key === 'End') return lastSlot - focusRef.current;
    return KEY_STEPS[key] ?? null;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const delta = stepFor(e.key);
    if (delta === null) return;
    moveBy(delta, true);
    e.preventDefault();
  };

  // Filling the page, the arrow keys move it while nothing else has the keyboard.
  useEffect(() => {
    if (!fill) return;
    const onWindowKey = (e: globalThis.KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || document.activeElement !== document.body) return;
      const delta = e.key === 'Home' ? -focusRef.current : e.key === 'End' ? lastSlot - focusRef.current : KEY_STEPS[e.key];
      if (delta === undefined) return;
      moveBy(delta, false);
      e.preventDefault();
    };
    window.addEventListener('keydown', onWindowKey);
    return () => window.removeEventListener('keydown', onWindowKey);
  }, [fill, lastSlot, moveBy]);

  const onCardClick = (i: number) => {
    if (dragging.current.suppressClick) return;
    if (slotOf[i] === focusRef.current) onOpen?.(items[i], i);
    else scrollToIndex(slotOf[i]);
  };

  return (
    <div
      className="sd-carousel"
      data-fill={fill || undefined}
      data-resting={resting || undefined}
      data-narrow={narrow || undefined}
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      style={{ '--sd-carousel-count': stops } as CSSProperties}
    >
      <div ref={stepRef} className="sd-carousel__step" aria-hidden="true" />
      <div ref={scrollerRef} className="sd-carousel__scroller" onScroll={onScroll} onKeyDown={onKeyDown}>
        <div className="sd-carousel__stage">
          {fill && <div className="sd-carousel__view">{children}</div>}
          <div className="sd-carousel__rail">
            <div className="sd-carousel__glow" aria-hidden="true" />
            <div className="sd-carousel__cards">
              {items.map((item, i) => (
                <button
                  key={item.id}
                  ref={(el) => {
                    cardRefs.current[i] = el;
                  }}
                  type="button"
                  className="sd-carousel__card"
                  data-arriving={arriving.has(item.id) || undefined}
                  style={{ zIndex: slotOf[i] + 1 }}
                  aria-current={slotOf[i] === focus || undefined}
                  aria-label={`${item.title} (${i + 1} of ${count})`}
                  tabIndex={slotOf[i] === focus || (itemAt[focus] == null && i === itemNear(slots, focus)) ? 0 : -1}
                  onClick={() => onCardClick(i)}
                >
                  {Math.abs(slotOf[i] - focus) <= LOAD_AHEAD ? <CarouselThumb item={item} /> : <span className="sd-carousel__placeholder" />}
                </button>
              ))}
              {Array.from({ length: skeletons }, (_, k) => (
                <span
                  key={`skeleton-${k}`}
                  ref={(el) => {
                    cardRefs.current[count + k] = el;
                  }}
                  className="sd-carousel__card sd-carousel__card--skeleton"
                  style={{ zIndex: itemAt.length + k + 1 }}
                  aria-hidden="true"
                >
                  <SkeletonThumb />
                </span>
              ))}
            </div>
          </div>
        </div>
        {Array.from({ length: stops }, (_, i) => (
          <div key={i} className="sd-carousel__snap" style={{ '--i': i } as CSSProperties} />
        ))}
        <div className="sd-carousel__track" />
      </div>
    </div>
  );
}
