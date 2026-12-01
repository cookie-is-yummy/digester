/*
 * Moving a scroller on our own clock, with its snapping off while it moves
 * (data-gliding, for CSS), for what the browser's own smooth scrolling
 * can't do:
 *
 * - springTo: a critically damped spring. Given a new target while moving
 *   (a swipe that carries on, skimming), it keeps its speed and turns
 *   towards it, so the motion never jerks; it settles without overshoot.
 * - glideTo: a timed glide with its own easing, e.g. the bounce back
 *   past the end.
 *
 * Pressing or touching the scroller stops either.
 */

/** The spring's stiffness (angular frequency, per second): about 0.35 s to settle. */
const OMEGA = 15;
/** Close enough to stop, in px and px per second. */
const REST_DISTANCE = 0.25;
const REST_SPEED = 4;

export type ScrollMotion = {
  springTo: (top: number) => void;
  glideTo: (top: number, ms: number, ease: (u: number) => number) => void;
  stop: () => void;
  /** Where it's heading, while it moves; null at rest. */
  target: () => number | null;
};

/**
 * `onRest` is called when a motion comes to its end by itself (not when
 * it's stopped): the browser's scrollend comes after every frame of a
 * motion like this, so it can't say when the scroller is at rest.
 */
export function createScrollMotion(scroller: HTMLElement, onRest?: () => void): ScrollMotion {
  let frame = 0;
  let heading: number | null = null;
  // The spring's state, kept here rather than read back, since scrollTop rounds.
  let x = 0;
  let v = 0;
  let springing = false;

  const stop = () => {
    cancelAnimationFrame(frame);
    heading = null;
    springing = false;
    v = 0;
    delete scroller.dataset.gliding;
    scroller.removeEventListener('pointerdown', stop);
    scroller.removeEventListener('touchstart', stop);
  };

  const begin = () => {
    cancelAnimationFrame(frame);
    if (scroller.dataset.gliding === undefined) {
      scroller.dataset.gliding = '';
      scroller.addEventListener('pointerdown', stop);
      scroller.addEventListener('touchstart', stop, { passive: true });
    }
  };

  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return {
    springTo(top) {
      if (reduced()) {
        stop();
        scroller.scrollTop = top;
        return;
      }
      if (!springing) {
        x = scroller.scrollTop;
        v = 0;
      }
      begin();
      springing = true;
      heading = top;
      let last = performance.now();
      const tick = (now: number) => {
        // Small fixed steps, so a slow frame doesn't throw it off.
        let dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        while (dt > 0) {
          const h = Math.min(dt, 1 / 240);
          v += (OMEGA * OMEGA * (top - x) - 2 * OMEGA * v) * h;
          x += v * h;
          dt -= h;
        }
        if (Math.abs(top - x) < REST_DISTANCE && Math.abs(v) < REST_SPEED) {
          scroller.scrollTop = top;
          stop();
          onRest?.();
          return;
        }
        scroller.scrollTop = x;
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    },

    glideTo(top, ms, ease) {
      if (reduced()) {
        stop();
        scroller.scrollTop = top;
        return;
      }
      begin();
      springing = false;
      heading = top;
      const from = scroller.scrollTop;
      const start = performance.now();
      const tick = (now: number) => {
        const u = Math.min(1, (now - start) / ms);
        scroller.scrollTop = from + (top - from) * ease(u);
        if (u < 1) frame = requestAnimationFrame(tick);
        else {
          stop();
          onRest?.();
        }
      };
      frame = requestAnimationFrame(tick);
    },

    stop,
    target: () => heading,
  };
}
