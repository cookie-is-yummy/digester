import { useCallback, useMemo, useRef, type CSSProperties } from 'react';
import { useSnapScroll } from '../carousel/useSnapScroll';
import { sessionDay, sessionTime } from './sessionDates';
import { SessionStack } from './SessionStack';
import type { ScrollSession } from './types';
import './SessionWheel.css';

/** The turn from one session to the next around the wheel, in degrees, as drawn (their dots 159 to 167 units apart on a 531-unit circle). */
export const WHEEL_STEP_DEG = 18;
/** Sessions this many steps from the focus or further are hidden (they have turned out of the box). */
const WHEEL_REACH = 3;
/** The circle's radius in design px, as drawn (531 units). */
export const WHEEL_RADIUS = 560.6;
/**
 * The line's layers, each a step further out and more out of focus (design
 * px of blur): more than the sessions themselves, growing faster towards the
 * top and bottom. The last carries on to the ends.
 */
const ARC_BLUR = [0, 0.8, 1.9, 3.2] as const;
const ARC_LAYERS = ARC_BLUR.length;

/** How far above or below the middle a session `steps` from the focus sits on the line, in design px. */
function heightAt(steps: number): number {
  return WHEEL_RADIUS * Math.sin((Math.min(steps, 90 / WHEEL_STEP_DEG) * WHEEL_STEP_DEG * Math.PI) / 180);
}

/**
 * The mask that shows layer `k` of the line: fully from k to k + 1 steps
 * either side of the middle, fading in over the step before and out over the
 * step after (the layer above takes over, so the line never thins). Layer 0
 * runs through the middle; the last runs on to the ends.
 */
function arcMask(k: number): string {
  const at = (steps: number, sign: 1 | -1) => `calc(50% ${sign < 0 ? '-' : '+'} ${heightAt(Math.max(0, steps)).toFixed(1)} * var(--sd-wheel-px))`;
  const last = k === ARC_LAYERS - 1;
  const top = last ? [`#000 0`, `#000 ${at(k, -1)}`] : [`transparent ${at(k + 2, -1)}`, `#000 ${at(k + 1, -1)}`, `#000 ${at(k, -1)}`];
  const middle = k === 0 ? [] : [`transparent ${at(k - 1, -1)}`, `transparent ${at(k - 1, 1)}`];
  const bottom = last ? [`#000 ${at(k, 1)}`, `#000 100%`] : [`#000 ${at(k, 1)}`, `#000 ${at(k + 1, 1)}`, `transparent ${at(k + 2, 1)}`];
  return `linear-gradient(to bottom, ${[...top, ...middle, ...bottom].join(', ')})`;
}
const ARC_MASKS = Array.from({ length: ARC_LAYERS }, (_, k) => arcMask(k));

/** When the sessions' thumbnails are shown instead of the plain cards. */
export type WheelPictures = 'never' | 'focused' | 'always';

export type SessionWheelProps = {
  /** Newest first: the newest sits at the top, and scrolling down goes back in time. */
  sessions: readonly ScrollSession[];
  /** The session in focus, if the parent steers it; the wheel starts on the first. */
  index?: number;
  /** Called once the scrolling comes to rest on another session. */
  onIndexChange?: (index: number) => void;
  /** The session in focus was clicked (or Enter pressed on it): reopen it. */
  onOpen?: (session: ScrollSession, index: number) => void;
  /**
   * 'focused' (the default, as drawn): the session in focus shows its
   * thumbnails and the rest plain cards; 'never' keeps them all plain;
   * 'always' shows every session's thumbnails.
   */
  pictures?: WheelPictures;
  /** "Today" and "Yesterday" are worked out from this; by default, now. */
  now?: Date;
  /** Names the wheel for screen readers. */
  label?: string;
};

/**
 * The session history's past scroll sessions on a wheel, as in session.svg:
 * a line curving round a centre off to the left, a dot on it for each
 * session with its day beside it ("Today", "Yesterday", "Nov 23"), along the
 * wheel's spoke, and a pile of what was watched beyond (SessionStack). The
 * session in focus sits at the wheel's rightmost point, in the middle, its
 * day and dot darker and the time it began just inside the circle; the
 * others turn away above and below, a little out of focus the further they
 * are (their dates, dots and piles, and the line itself; the piles also a
 * little smaller and fainter), as the media carousel's, less pronounced.
 *
 * It scrolls like the media carousel (wheel, trackpad, touch, dragging with
 * the mouse, the arrow keys), snapped to one session per step, and tells the
 * parent which session it rests on. Clicking another session turns it into
 * focus; clicking the one in focus reopens it.
 */
export function SessionWheel({ sessions, index, onIndexChange, onOpen, pictures = 'focused', now, label = 'Scroll sessions' }: SessionWheelProps) {
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const ids = useMemo(() => sessions.map((s) => s.id), [sessions]);
  const days = useMemo(() => sessions.map((s) => sessionDay(s.startedAt, now)), [sessions, now]);
  const times = useMemo(() => sessions.map((s) => sessionTime(s.startedAt)), [sessions]);
  const count = sessions.length;

  /** Turns every session to where the scroll position puts it. */
  const onFrame = useCallback((position: number) => {
    itemRefs.current.forEach((el, i) => {
      if (!el) return;
      const t = i - position;
      const hidden = Math.abs(t) >= WHEEL_REACH;
      el.style.visibility = hidden ? 'hidden' : '';
      if (hidden) return;
      el.style.setProperty('--t', t.toFixed(4));
      // How far from the focus, in steps: its pile is out of focus with it.
      el.style.setProperty('--d', Math.abs(t).toFixed(4));
      // How much it is the one in focus, 0 to 1: its date and dot darken with it.
      el.style.setProperty('--f', Math.max(0, 1 - Math.abs(t)).toFixed(3));
      // Its time shows only in focus, gone by halfway to the next.
      el.style.setProperty('--ft', Math.max(0, 1 - 2 * Math.abs(t)).toFixed(3));
      // Fading from one step out until it is hidden: half gone two steps out.
      el.style.setProperty('--o', Math.min(1, (WHEEL_REACH - Math.abs(t)) / (WHEEL_REACH - 1)).toFixed(3));
    });
  }, []);

  const snap = useSnapScroll({ ids, onFrame, index, onIndexChange });
  const { scrollerRef, stepRef, focus, rested, scrollToIndex, onScroll, onKeyDown, dragging } = snap;

  const onItemClick = (i: number) => {
    if (dragging.current.suppressClick) return;
    if (i === focus) onOpen?.(sessions[i], i);
    else scrollToIndex(i);
  };

  const showPictures = (i: number) => pictures === 'always' || (pictures === 'focused' && i === rested && i === focus);

  return (
    <div className="sd-wheel" role="region" aria-roledescription="carousel" aria-label={label} style={{ '--sd-wheel-count': count, '--sd-wheel-radius': `calc(${WHEEL_RADIUS} * var(--sd-wheel-px))` } as CSSProperties}>
      <div ref={stepRef} className="sd-wheel__step" aria-hidden="true" />
      <div ref={scrollerRef} className="sd-wheel__scroller" onScroll={onScroll} onKeyDown={onKeyDown}>
        <div className="sd-wheel__stage">
          <div className="sd-wheel__arc" aria-hidden="true">
            {ARC_MASKS.map((mask, k) => (
              <div key={k} className="sd-wheel__circle" style={{ maskImage: mask, '--blur': ARC_BLUR[k], zIndex: k } as CSSProperties} />
            ))}
          </div>
          {sessions.map((session, i) => (
            <button
              key={session.id}
              ref={(el) => {
                itemRefs.current[i] = el;
              }}
              type="button"
              className="sd-wheel__item"
              style={{ zIndex: count - Math.abs(i - focus) }}
              aria-current={i === focus || undefined}
              aria-label={
                `${days[i]}, ${times[i]}: ${session.items.length} ${session.items.length === 1 ? 'item' : 'items'}` +
                (session.running ? ', still going' : '') +
                (i === focus ? '. Reopen this scroll session' : ` (${i + 1} of ${count})`)
              }
              tabIndex={i === focus ? 0 : -1}
              onClick={() => onItemClick(i)}
            >
              <span className="sd-wheel__spoke">
                <span className={session.running ? 'sd-wheel__dot sd-wheel__dot--live' : 'sd-wheel__dot'} />
                <span className="sd-wheel__time" aria-hidden="true">
                  {times[i]}
                </span>
                <span className="sd-wheel__label">{days[i]}</span>
                <span className="sd-wheel__pile">
                  <SessionStack session={session} pictures={showPictures(i)} />
                </span>
              </span>
            </button>
          ))}
        </div>
        {sessions.map((session, i) => (
          <div key={session.id} className="sd-wheel__snap" style={{ '--i': i } as CSSProperties} />
        ))}
        <div className="sd-wheel__track" />
      </div>
    </div>
  );
}
