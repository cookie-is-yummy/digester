import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import type { EmbedItem } from '../embed/types';
import { CarouselThumb, thumbShapeOf } from './CarouselThumb';
import { extraOffset, placeAt, REACH, spacingTotals } from './layout';
import { useDragToScroll } from './useDragToScroll';
import './MediaCarousel.css';

export type MediaCarouselProps = {
  items: readonly EmbedItem[];
  /** The item in focus, if the parent steers it; the carousel starts on the first. */
  index?: number;
  /** Called whenever another item settles into focus. */
  onIndexChange?: (index: number) => void;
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
  /** Eased out of focus (shifted right and blurred), while the person watches; hovering or scrolling brings it back. */
  resting?: boolean;
  /** Names the carousel for screen readers. */
  label?: string;
};

/** Pictures are loaded for the items this close to the focus. */
const LOAD_AHEAD = REACH + 2;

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
export function MediaCarousel({ items, index, onIndexChange, onActivity, onOpen, children, resting = false, label = 'Results' }: MediaCarouselProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const stepRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [focus, setFocus] = useState(0);
  const focusRef = useRef(0);
  /** The last index reported through onIndexChange, so the echo of it in `index` isn't taken as steering. */
  const reportedRef = useRef(0);
  const count = items.length;
  const totals = useMemo(() => spacingTotals(items.map(thumbShapeOf)), [items]);
  const fill = children !== undefined;

  /** One item's height of scrolling, in screen px. */
  const step = useCallback(() => stepRef.current?.getBoundingClientRect().height || 1, []);

  /** Places every thumbnail for the current scroll position. */
  const place = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const position = scroller.scrollTop / step();
    cardRefs.current.forEach((card, i) => {
      if (!card) return;
      const t = i - position;
      const hidden = Math.abs(t) > REACH;
      card.style.visibility = hidden ? 'hidden' : '';
      if (hidden) return;
      const p = placeAt(t);
      card.style.setProperty('--x', p.x.toFixed(2));
      card.style.setProperty('--y', (p.y + extraOffset(totals, i, position)).toFixed(2));
      card.style.setProperty('--r', p.rotate.toFixed(2));
      card.style.setProperty('--s', p.scale.toFixed(4));
      card.style.setProperty('--o', p.opacity.toFixed(3));
      card.style.setProperty('--sd-thumb-wash', p.wash.toFixed(3));
      card.style.setProperty('--sd-thumb-blur', p.blur.toFixed(2));
    });
    const settled = Math.min(count - 1, Math.max(0, Math.round(position)));
    if (settled !== focusRef.current) {
      focusRef.current = settled;
      setFocus(settled);
      reportedRef.current = settled;
      onIndexChange?.(settled);
    }
  }, [count, onIndexChange, step, totals]);

  const onScroll = () => {
    place();
    onActivity?.();
  };

  const scrollToIndex = useCallback(
    (i: number, smooth = true) => {
      const scroller = scrollerRef.current;
      if (!scroller) return;
      const target = Math.min(count - 1, Math.max(0, i));
      scroller.scrollTo({ top: target * step(), behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto' });
    },
    [count, step],
  );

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

  // Fewer items than before: keep the focus on one that exists.
  useEffect(() => {
    if (focusRef.current > count - 1) scrollToIndex(count - 1, false);
  }, [count, scrollToIndex]);

  const moveBy = useCallback(
    (delta: number, focusCard: boolean) => {
      const next = Math.min(count - 1, Math.max(0, focusRef.current + delta));
      scrollToIndex(next);
      if (focusCard) cardRefs.current[next]?.focus({ preventScroll: true });
    },
    [count, scrollToIndex],
  );

  const stepFor = (key: string): number | null => {
    if (key === 'Home') return -count;
    if (key === 'End') return count;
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
      const delta = e.key === 'Home' ? -count : e.key === 'End' ? count : KEY_STEPS[e.key];
      if (delta === undefined) return;
      moveBy(delta, false);
      e.preventDefault();
    };
    window.addEventListener('keydown', onWindowKey);
    return () => window.removeEventListener('keydown', onWindowKey);
  }, [fill, count, moveBy]);

  const onCardClick = (i: number) => {
    if (dragging.current.suppressClick) return;
    if (i === focusRef.current) onOpen?.(items[i], i);
    else scrollToIndex(i);
  };

  return (
    <div
      className="sd-carousel"
      data-fill={fill || undefined}
      data-resting={resting || undefined}
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      style={{ '--sd-carousel-count': count } as CSSProperties}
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
                  style={{ zIndex: i + 1 }}
                  aria-current={i === focus || undefined}
                  aria-label={`${item.title} (${i + 1} of ${count})`}
                  tabIndex={i === focus ? 0 : -1}
                  onClick={() => onCardClick(i)}
                >
                  {Math.abs(i - focus) <= LOAD_AHEAD ? <CarouselThumb item={item} /> : <span className="sd-carousel__placeholder" />}
                </button>
              ))}
            </div>
          </div>
        </div>
        {items.map((item, i) => (
          <div key={item.id} className="sd-carousel__snap" style={{ '--i': i } as CSSProperties} />
        ))}
        <div className="sd-carousel__track" />
      </div>
    </div>
  );
}
