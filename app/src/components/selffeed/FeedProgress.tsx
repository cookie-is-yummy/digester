import { useImperativeHandle, useRef, type Ref } from 'react';
import './FeedProgress.css';

/** Moves the bar from outside, every frame, without re-rendering anything. */
export type FeedProgressHandle = {
  /** How far through the results, 0 to 1. */
  set: (fraction: number) => void;
};

/**
 * A thin line along the top of the page that fills from the left as the person
 * scrolls through the results: full at the last one. Set on every frame of
 * scrolling through `handleRef` (FeedViewer's `onProgress`).
 */
export function FeedProgress({ handleRef }: { handleRef: Ref<FeedProgressHandle> }) {
  const fill = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  useImperativeHandle(
    handleRef,
    () => ({
      set: (fraction) => {
        const f = Math.min(1, Math.max(0, fraction));
        fill.current?.style.setProperty('transform', `scaleX(${f.toFixed(4)})`);
        bar.current?.setAttribute('aria-valuenow', String(Math.round(f * 100)));
      },
    }),
    [],
  );
  return (
    <div ref={bar} className="sd-feed-progress" role="progressbar" aria-label="How far through the results" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0}>
      <div ref={fill} className="sd-feed-progress__fill" />
    </div>
  );
}
