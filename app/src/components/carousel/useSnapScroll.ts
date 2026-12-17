import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { useDragToScroll, type DragState } from './useDragToScroll';

/** Without a scrollend event, the scrolling has come to rest after this long (ms) without moving. */
const REST_MS = 150;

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

export type SnapScrollOptions = {
  /** The items' ids, in order: the one in focus stays in focus when the list changes around it. */
  ids: readonly string[];
  /** Called on every frame of scrolling with where it is, in items (2.5 is halfway from the third to the fourth). */
  onFrame: (position: number) => void;
  /** The item in focus, if the parent steers it. */
  index?: number;
  /** Called once the scrolling comes to rest on another item, not for each item passed on the way. */
  onIndexChange?: (index: number) => void;
  /** Only presses inside this (a selector) start a mouse drag; anywhere in the scroller without it. */
  dragHandle?: string;
};

export type SnapScroll = {
  /** The scrolling box: overflow auto, snapping to elements placed one step apart. */
  scrollerRef: RefObject<HTMLDivElement | null>;
  /** An invisible element one step tall: its height is one item's worth of scrolling. */
  stepRef: RefObject<HTMLDivElement | null>;
  /** The item nearest the scroll position, as it passes. */
  focus: number;
  /** The item the scrolling last came to rest on. */
  rested: number;
  scrollToIndex: (index: number) => void;
  /** For the scroller's onScroll. */
  onScroll: () => void;
  /** For the scroller's onKeyDown: the arrow keys, Page Up and Down, Home and End move the focus. */
  onKeyDown: (e: KeyboardEvent) => void;
  /** Whether the press that ended was a drag (its click should do nothing). */
  dragging: RefObject<DragState>;
};

/**
 * The browser's own scrolling, snapped to one item per step, for a list
 * drawn from the scroll position rather than laid out by it (a wheel of
 * sessions or thumbnails). The page supplies the scroller, the step element
 * and one snap point per item; this keeps the position, the item in focus and
 * the item at rest, and adds mouse dragging and the keys.
 */
export function useSnapScroll({ ids, onFrame, index, onIndexChange, dragHandle }: SnapScrollOptions): SnapScroll {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const stepRef = useRef<HTMLDivElement>(null);
  const count = ids.length;
  const [focus, setFocus] = useState(0);
  const [rested, setRested] = useState(0);
  const focusRef = useRef(0);
  /** The last index reported, so the echo of it in `index` isn't taken as steering. */
  const reportedRef = useRef(0);
  const focusedId = useRef<string | undefined>(ids[0]);
  const idsRef = useRef(ids);
  idsRef.current = ids;

  const step = useCallback(() => stepRef.current?.getBoundingClientRect().height || 1, []);

  const place = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const position = scroller.scrollTop / step();
    onFrame(position);
    const nearest = Math.min(count - 1, Math.max(0, Math.round(position)));
    if (nearest !== focusRef.current) {
      focusRef.current = nearest;
      focusedId.current = idsRef.current[nearest];
      setFocus(nearest);
    }
  }, [count, onFrame, step]);

  const restTimer = useRef(0);
  const report = useCallback(() => {
    window.clearTimeout(restTimer.current);
    // Mid-drag: the browser's scrollend comes after each move of a drag, so
    // the items passed aren't at rest. The drag ends in a scroll that reports.
    if (dragging.current.active) return;
    setRested(focusRef.current);
    if (focusRef.current === reportedRef.current) return;
    reportedRef.current = focusRef.current;
    onIndexChange?.(focusRef.current);
  }, [onIndexChange]);

  const onScroll = useCallback(() => {
    place();
    window.clearTimeout(restTimer.current);
    restTimer.current = window.setTimeout(report, REST_MS);
  }, [place, report]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    scroller?.addEventListener('scrollend', report);
    return () => {
      scroller?.removeEventListener('scrollend', report);
      window.clearTimeout(restTimer.current);
    };
  }, [report]);

  const scrollToIndex = useCallback(
    (i: number) => {
      const scroller = scrollerRef.current;
      if (!scroller) return;
      const target = Math.min(count - 1, Math.max(0, i));
      scroller.scrollTo({ top: target * step(), behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    },
    [count, step],
  );

  const dragging = useDragToScroll(scrollerRef, step, scrollToIndex, dragHandle);

  // Placed before the first paint, and again whenever the size changes (the step is in rem).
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

  // Steered from outside: a new index, not one just reported.
  useEffect(() => {
    if (index === undefined || index === reportedRef.current) return;
    reportedRef.current = index;
    if (index !== focusRef.current) scrollToIndex(index);
  }, [index, scrollToIndex]);

  // The list changed: stay on the same item wherever it now is, or else on one that exists.
  useLayoutEffect(() => {
    const kept = focusedId.current === undefined ? -1 : ids.indexOf(focusedId.current);
    const target = kept !== -1 ? kept : Math.min(focusRef.current, Math.max(0, count - 1));
    focusedId.current = ids[target];
    const scroller = scrollerRef.current;
    if (!scroller || target === focusRef.current) return;
    focusRef.current = target;
    reportedRef.current = target;
    setFocus(target);
    setRested(target);
    scroller.scrollTop = target * step();
    place();
    onIndexChange?.(target);
  }, [ids, count, onIndexChange, place, step]);

  const onKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const delta = e.key === 'Home' ? -count : e.key === 'End' ? count : KEY_STEPS[e.key];
      if (delta === undefined) return;
      scrollToIndex(focusRef.current + delta);
      e.preventDefault();
    },
    [count, scrollToIndex],
  );

  return { scrollerRef, stepRef, focus, rested, scrollToIndex, onScroll, onKeyDown, dragging };
}
