import { useEffect, useRef, type RefObject } from 'react';

/** How far the wheel must go (in items) before it moves to the next one; less springs back. */
const COMMIT = 0.2;
/** Before that, the view follows the wheel this much (a little give, so it's felt). */
const GIVE = 0.6;
/** A gap this long (ms) between wheel events ends a gesture. */
const GESTURE_GAP = 140;
/** After moving on, a wheel that keeps going (a trackpad's glide) is ignored unless it speeds up again: by this much. */
const SPEED_UP = 1.3;
/** Over the thumbnails, each further this much of wheel (in items) moves on one more: a little quicker than the scrolling itself. */
const SKIM = 0.75;

export type WheelStepOptions = {
  /** One item's height of scrolling, in screen px. */
  step: () => number;
  /** How many places there are to stop at. */
  stops: () => number;
  /** Where the carousel is, in items (from the scroll position). */
  position: () => number;
  /** Glides to an item (eased, with snapping off). */
  glideTo: (index: number) => void;
  /** Called when the wheel takes over, so a glide or bounce under way can stop. */
  interrupt: () => void;
  /**
   * Whether a wheel over this element skims: moves on as many items as the
   * swipe carries, quicker than scrolling, rather than one. Over the
   * thumbnails, someone is looking for something further along.
   */
  skims?: (target: EventTarget | null) => boolean;
};

/**
 * The wheel and the trackpad on a snapping scroller. Over what's in focus,
 * one item per gesture: however hard or long the swipe (or a trackpad's
 * glide after it), it goes on to the next item, never past it, so nobody has
 * to aim; the wheel's next click, after a pause, goes on again. Where
 * `skims` says so (the thumbnails), a swipe goes on as far as it carries,
 * an item for every three quarters of an item's worth of wheel (a little
 * quicker than scrolling). Either way a small nudge moves the view a little
 * and springs back.
 *
 * Touch, dragging and the keys are left as they are.
 */
export function useWheelStep(scrollerRef: RefObject<HTMLElement | null>, options: WheelStepOptions) {
  const opts = useRef(options);
  useEffect(() => {
    opts.current = options;
  });

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    /**
     * The gesture under way: where it started, how far the wheel has gone
     * (px), how many items it has moved on (0 for none yet), whether it
     * skims, and the size of the last wheel event, to tell a new push from
     * a glide dying away.
     */
    let gesture: { origin: number; offset: number; moved: number; skims: boolean; lastSize: number } | null = null;
    let endTimer = 0;

    const settle = () => {
      const g = gesture;
      gesture = null;
      if (g && g.moved === 0) opts.current.glideTo(g.origin);
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return; // pinch to zoom
      const { step, stops, position, glideTo, interrupt, skims } = opts.current;
      const size = step();
      const scale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? scroller.clientHeight : 1;
      const dy = e.deltaY * scale;
      if (Math.abs(e.deltaX * scale) > Math.abs(dy)) return; // sideways: not ours
      e.preventDefault();
      if (dy === 0) return;

      window.clearTimeout(endTimer);
      endTimer = window.setTimeout(settle, GESTURE_GAP);

      if (gesture && gesture.moved !== 0 && !gesture.skims) {
        // Moved on already: the rest of this swipe (or its glide) is ignored, unless it's a new push.
        const fresh = Math.abs(dy) > gesture.lastSize * SPEED_UP && Math.sign(dy) === Math.sign(gesture.moved);
        gesture.lastSize = Math.abs(dy);
        if (!fresh) return;
        gesture = null;
      }
      if (!gesture) {
        interrupt();
        gesture = { origin: Math.round(position()), offset: 0, moved: 0, skims: skims?.(e.target) ?? false, lastSize: 0 };
      }
      gesture.offset += dy;
      gesture.lastSize = Math.abs(dy);

      const distance = Math.abs(gesture.offset) / size;
      const dir = Math.sign(gesture.offset);
      const wanted = distance < COMMIT ? 0 : gesture.skims ? 1 + Math.floor((distance - COMMIT) / SKIM) : 1;
      const target = Math.min(stops() - 1, Math.max(0, gesture.origin + dir * wanted));
      const moved = target - gesture.origin;
      if (moved !== 0) {
        if (moved !== gesture.moved) glideTo(target);
        gesture.moved = moved;
        return;
      }
      // Not far enough yet (or nowhere further to go): a little give, never as far as the next item.
      gesture.moved = 0;
      const give = Math.max(-COMMIT * size, Math.min(COMMIT * size, gesture.offset)) * GIVE;
      scroller.dataset.gliding = '';
      scroller.scrollTop = gesture.origin * size + give;
    };

    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      window.clearTimeout(endTimer);
      scroller.removeEventListener('wheel', onWheel);
    };
  }, [scrollerRef]);
}
