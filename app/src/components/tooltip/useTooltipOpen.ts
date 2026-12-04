import { useCallback, useEffect, useState } from 'react';

/** Wait this long on something before its first tooltip appears. */
export const TOOLTIP_OPEN_DELAY_MS = 500;
/** After a tooltip closes, the next one opens at once for this long (moving between buttons or down a list). */
export const TOOLTIP_WARM_MS = 400;

// Shared by every tooltip in the app, so moving from one to the next feels continuous.
let lastClosedAt = 0;

/**
 * Whether a tooltip should be open, given whether its anchor is hovered or
 * keyboard-focused. Opens after a short delay, or at once if another
 * tooltip has just closed. Closes on any scroll.
 */
export function useTooltipOpen(engaged: boolean, delay = TOOLTIP_OPEN_DELAY_MS) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!engaged) {
      setOpen((wasOpen) => {
        if (wasOpen) lastClosedAt = Date.now();
        return false;
      });
      return;
    }
    const warm = Date.now() - lastClosedAt < TOOLTIP_WARM_MS;
    const timer = window.setTimeout(() => setOpen(true), warm ? 0 : delay);
    return () => window.clearTimeout(timer);
  }, [engaged, delay]);

  const close = useCallback(() => setOpen(false), []);

  // A scroll moves the anchor away from the tooltip: close rather than float.
  useEffect(() => {
    if (!open) return;
    window.addEventListener('scroll', close, true);
    return () => window.removeEventListener('scroll', close, true);
  }, [open, close]);

  return open;
}
