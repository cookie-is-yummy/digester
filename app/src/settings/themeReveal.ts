import { flushSync } from 'react-dom';
import { applyTheme, resolveTheme } from './useTheme';

/*
 * Settings › Appearance: a new theme spreads out in a circle from where it was
 * chosen (the person, 18 Dec). The page is caught as it is, the new theme put
 * on, and the new page uncovered by a growing circle (the View Transitions
 * API, in Chromium and so in the desktop app). Without it, or with reduced
 * motion, or when the page's look doesn't change ("Match system" while the
 * system is already that), the theme just changes.
 */

const DURATION = 520;

type ViewTransitionDocument = Document & { startViewTransition?: (update: () => void) => { ready: Promise<void>; finished: Promise<void> } };

/** Sets the theme with `set` (the stored setting), revealed from the point (x, y) in the window. */
export function revealTheme(next: string, set: (theme: string) => void, x: number, y: number) {
  const doc = document as ViewTransitionDocument;
  const root = document.documentElement;
  const still = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!doc.startViewTransition || still || resolveTheme(next) === root.dataset.theme) {
    set(next);
    return;
  }
  root.dataset.themeReveal = '';
  const transition = doc.startViewTransition(() => {
    flushSync(() => set(next));
    applyTheme(next);
  });
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  void transition.ready
    .then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: DURATION, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' },
      );
    })
    .catch(() => {});
  void transition.finished.finally(() => delete root.dataset.themeReveal);
}
