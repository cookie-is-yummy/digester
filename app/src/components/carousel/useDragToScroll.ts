import { useEffect, useRef, type RefObject } from 'react';

/** How far the mouse must move before a press becomes a drag, in screen px. */
const THRESHOLD = 4;
/** How far ahead a flick carries, in ms of its speed at release. */
const THROW = 180;
/** Velocity is read over the last this many ms of the drag. */
const SAMPLE_MS = 80;

export type DragState = {
  /** The press that just ended was a drag: its click should do nothing. */
  suppressClick: boolean;
  /** A drag is under way (the mouse is down and has moved): the scroll positions it passes aren't at rest. */
  active: boolean;
};

/**
 * Lets the mouse drag a snapping scroller, as touch already can. While
 * dragging, the scroller follows the pointer with snapping off (the
 * scroller's `data-dragging`, for CSS); on release it carries on in the
 * direction of the flick and settles on the nearest item (`settle`). A drag
 * swallows the click that ends it. Touch and pens are left to the browser.
 * With `handle` (a selector), only presses inside it start a drag.
 */
export function useDragToScroll(
  scrollerRef: RefObject<HTMLElement | null>,
  step: () => number,
  settle: (index: number) => void,
  handle?: string,
): RefObject<DragState> {
  const state = useRef<DragState>({ suppressClick: false, active: false });
  const settleRef = useRef(settle);
  const stepRef = useRef(step);
  useEffect(() => {
    settleRef.current = settle;
    stepRef.current = step;
  });

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    let press: { id: number; y: number; top: number; moved: boolean; samples: { y: number; at: number }[] } | null = null;
    let restoreTimer = 0;

    const restoreSnap = () => {
      window.clearTimeout(restoreTimer);
      delete scroller.dataset.dragging;
    };

    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      if (handle && !(e.target instanceof Element && e.target.closest(handle))) return;
      restoreSnap();
      state.current.suppressClick = false;
      press = { id: e.pointerId, y: e.clientY, top: scroller.scrollTop, moved: false, samples: [{ y: e.clientY, at: e.timeStamp }] };
    };

    const move = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return;
      const dy = e.clientY - press.y;
      if (!press.moved) {
        if (Math.abs(dy) < THRESHOLD) return;
        press.moved = true;
        state.current.active = true;
        scroller.dataset.dragging = '';
        scroller.setPointerCapture(e.pointerId);
      }
      scroller.scrollTop = press.top - dy;
      press.samples.push({ y: e.clientY, at: e.timeStamp });
      while (press.samples.length > 2 && e.timeStamp - press.samples[0].at > SAMPLE_MS) press.samples.shift();
      e.preventDefault();
    };

    const up = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return;
      const { moved, samples } = press;
      press = null;
      if (!moved) return;
      state.current.active = false;
      state.current.suppressClick = true;
      // The click (if any) comes straight after; let the next press start afresh.
      window.setTimeout(() => (state.current.suppressClick = false), 0);
      const first = samples[0];
      const last = samples[samples.length - 1];
      const velocity = last.at > first.at ? (last.y - first.y) / (last.at - first.at) : 0; // px per ms, pointer
      const landing = scroller.scrollTop - velocity * THROW;
      settleRef.current(Math.round(landing / stepRef.current()));
      // Snapping back on once the scroll has come to rest (scrollend, or a fallback).
      const onEnd = () => {
        scroller.removeEventListener('scrollend', onEnd);
        restoreSnap();
      };
      scroller.addEventListener('scrollend', onEnd);
      restoreTimer = window.setTimeout(onEnd, 700);
    };

    scroller.addEventListener('pointerdown', down);
    scroller.addEventListener('pointermove', move);
    scroller.addEventListener('pointerup', up);
    scroller.addEventListener('pointercancel', up);
    return () => {
      window.clearTimeout(restoreTimer);
      scroller.removeEventListener('pointerdown', down);
      scroller.removeEventListener('pointermove', move);
      scroller.removeEventListener('pointerup', up);
      scroller.removeEventListener('pointercancel', up);
    };
  }, [scrollerRef, handle]);

  return state;
}
