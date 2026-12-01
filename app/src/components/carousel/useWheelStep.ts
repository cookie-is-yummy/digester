import { useEffect, useRef, type RefObject } from 'react';

/** How far the wheel must go (in items) before it moves to the next one; less springs back. */
const COMMIT = 0.2;
/** Before that, the view follows the wheel this much (a little give, so it's felt). */
const GIVE = 0.6;
/**
 * A gap this long (ms) between wheel events ends a gesture. A trackpad's
 * glide after a swipe sends events without gaps, however uneven they are,
 * so the glide stays part of the swipe that started it. Gaps are read from
 * the events' own times, so a busy moment on the page (a player loading)
 * can't split one swipe into two.
 */
const GESTURE_GAP = 180;
/** Skimming settles sooner: the motion is already under way. */
const SKIM_GAP = 110;
/** Skimming, the carousel moves this much further than the wheel: a little quicker than scrolling. */
const SKIM_GAIN = 1.35;
/** Skimming, it comes to rest on the next item once this far towards it (in items); else back on the last one passed. */
const SKIM_LAND = 0.3;

export type WheelStepOptions = {
  /** One item's height of scrolling, in screen px. */
  step: () => number;
  /** How many places there are to stop at. */
  stops: () => number;
  /** Where the carousel is, in items: where it's heading, if it's moving. */
  position: () => number;
  /**
   * Moves the scroller towards a scroll position (px), smoothly, with
   * snapping off; called again with a new one, it turns towards that
   * without losing speed (scrollMotion.ts, springTo).
   */
  moveTo: (top: number) => void;
  /**
   * Whether a wheel over this element skims: follows the wheel along as
   * many items as it carries, rather than one. Over the thumbnails,
   * someone is looking for something further along.
   */
  skims?: (target: EventTarget | null) => boolean;
};

/**
 * The wheel and the trackpad on a snapping scroller.
 *
 * Over what's in focus, one item per gesture: however hard, long or uneven
 * the swipe (and the trackpad's glide after it), it goes on to the next
 * item, never past it, so nobody has to aim. A new gesture starts only
 * after a pause in the wheel. A small nudge gives a little and springs back.
 *
 * Where `skims` says so (the thumbnails), the carousel follows the wheel
 * continuously, a little quicker than it, and once the wheel stops it
 * settles once, on the item it was heading for.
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
     * The gesture under way: the item it started on, how far the wheel has
     * gone (px), whether it skims, and (one at a time) whether it has
     * moved on already.
     */
    let gesture: { origin: number; offset: number; skims: boolean; moved: boolean; lastAt: number; settled: boolean } | null = null;
    let endTimer = 0;

    /** Where skimming has got to, in items. */
    const skimAt = (g: { origin: number; offset: number }, size: number, last: number) =>
      Math.min(last, Math.max(0, g.origin + (g.offset * SKIM_GAIN) / size));

    /** The wheel has paused: the carousel comes to rest. The gesture is kept, in case the pause was the page being busy rather than the wheel stopping. */
    const settle = () => {
      const g = gesture;
      if (!g || g.settled) return;
      g.settled = true;
      const { step, stops, moveTo } = opts.current;
      const size = step();
      if (g.skims) {
        // Come to rest once: on the item it was heading for, if it's most of the way there.
        const at = skimAt(g, size, stops() - 1);
        const passed = g.offset > 0 ? Math.floor(at) : Math.ceil(at);
        const toward = Math.abs(at - passed) >= SKIM_LAND ? passed + Math.sign(g.offset) : passed;
        moveTo(Math.min(stops() - 1, Math.max(0, toward)) * size);
      } else if (!g.moved) {
        moveTo(g.origin * size); // a nudge: back
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return; // pinch to zoom
      const { step, stops, position, moveTo, skims } = opts.current;
      const size = step();
      const scale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? scroller.clientHeight : 1;
      const dy = e.deltaY * scale;
      if (Math.abs(e.deltaX * scale) > Math.abs(dy)) return; // sideways: not ours
      e.preventDefault();
      if (dy === 0) return;

      const gap = (g: { skims: boolean }) => (g.skims ? SKIM_GAP : GESTURE_GAP);
      if (!gesture || e.timeStamp - gesture.lastAt > gap(gesture)) {
        gesture = { origin: Math.round(position()), offset: 0, skims: skims?.(e.target) ?? false, moved: false, lastAt: 0, settled: false };
      }
      gesture.lastAt = e.timeStamp;
      gesture.settled = false;
      window.clearTimeout(endTimer);
      endTimer = window.setTimeout(settle, gap(gesture));
      const last = stops() - 1;

      if (gesture.skims) {
        // Follow the wheel; where to stop is decided once it stops.
        gesture.offset += dy;
        moveTo(skimAt(gesture, size, last) * size);
        return;
      }

      // One at a time: once moved on, the rest of this gesture is spent.
      if (gesture.moved) return;
      gesture.offset += dy;
      const target = Math.min(last, Math.max(0, gesture.origin + Math.sign(gesture.offset)));
      if (Math.abs(gesture.offset) >= COMMIT * size && target !== gesture.origin) {
        gesture.moved = true;
        moveTo(target * size);
        return;
      }
      // Not far enough yet (or nowhere further to go): a little give, never as far as the next item.
      const give = Math.max(-COMMIT * size, Math.min(COMMIT * size, gesture.offset)) * GIVE;
      moveTo(gesture.origin * size + give);
    };

    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      window.clearTimeout(endTimer);
      scroller.removeEventListener('wheel', onWheel);
    };
  }, [scrollerRef]);
}
