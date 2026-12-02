import { useCallback, useState } from 'react';
import { browserStorage, type KeyValueStorage } from '../../storage';

/*
 * How wide a side panel is, as the person dragged it: the left sidebar, the
 * browser at the right. Widths are in design px (the CSS's own px, which the
 * whole interface scales from; vite.config.ts), so a panel keeps its width
 * when the interface's scale changes. A width is the person's preference on
 * this device: kept in localStorage, not with their projects.
 */

export type PanelWidth = {
  /** Now, in design px. */
  width: number;
  /** Its default, and what a double-click on the handle goes back to. */
  initial: number;
  min: number;
  max: number;
  /** While it's being dragged: the panel follows the pointer, with no easing. */
  resizing: boolean;
  /** A new width, kept to min and max. `keep` saves it (at the end of a drag, or a key press). */
  set: (width: number, keep?: boolean) => void;
  setResizing: (resizing: boolean) => void;
  /** Back to the default (and forgets the kept width). */
  reset: () => void;
};

export function usePanelWidth({
  key,
  initial,
  min,
  max,
  storage = browserStorage(),
}: {
  /** Where it's kept, e.g. 'sd.sidebar.width'. */
  key: string;
  initial: number;
  min: number;
  max: number;
  storage?: KeyValueStorage | null;
}): PanelWidth {
  const clamp = useCallback((w: number) => Math.round(Math.min(max, Math.max(min, w)) * 100) / 100, [min, max]);
  const [width, setWidth] = useState(() => {
    try {
      const kept = Number(storage?.getItem(key));
      if (kept > 0) return clamp(kept);
    } catch {
      // Not kept, or can't be read: the default.
    }
    return initial;
  });
  const [resizing, setResizing] = useState(false);

  const set = useCallback(
    (w: number, keep = false) => {
      const next = clamp(w);
      setWidth(next);
      if (!keep) return;
      try {
        storage?.setItem(key, String(next));
      } catch {
        // Not kept past this session.
      }
    },
    [clamp, key, storage],
  );

  const reset = useCallback(() => {
    setWidth(initial);
    try {
      storage?.setItem(key, '');
    } catch {
      // Nothing kept to forget.
    }
  }, [initial, key, storage]);

  return { width, initial, min, max, resizing, set, setResizing, reset };
}

/** A design-px width as CSS: rem, so it scales with the rest of the interface. */
export const panelWidthCss = (width: number) => `${+(width / 16).toFixed(5)}rem`;
