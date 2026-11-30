import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import './SidebarTooltip.css';

/** Wait this long on a row before the first tooltip appears. */
const OPEN_DELAY_MS = 500;
/** After a tooltip closes, the next one opens at once for this long (moving down a list). */
const WARM_MS = 400;
let lastClosedAt = 0;

export type SidebarTooltipProps = {
  /** The row the tooltip belongs to. */
  anchorRef: RefObject<HTMLElement | null>;
  /** Whether the row is hovered or keyboard-focused. */
  engaged: boolean;
  title: string;
  subtitle?: string;
};

/**
 * Card shown beside the sidebar for the hovered row: full title and a
 * secondary line (e.g. the date). It sits just outside the sidebar's right
 * edge, so it is rendered in a portal and never clipped by the sidebar.
 * The sidebar element should carry `data-sd-sidebar`.
 */
export function SidebarTooltip({ anchorRef, engaged, title, subtitle }: SidebarTooltipProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useEffect(() => {
    if (!engaged) {
      setOpen((wasOpen) => {
        if (wasOpen) lastClosedAt = Date.now();
        return false;
      });
      return;
    }
    const warm = Date.now() - lastClosedAt < WARM_MS;
    const timer = window.setTimeout(() => setOpen(true), warm ? 0 : OPEN_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [engaged]);

  useLayoutEffect(() => {
    if (!open || !anchorRef.current) return;
    const row = anchorRef.current.getBoundingClientRect();
    const edge = anchorRef.current.closest('[data-sd-sidebar]')?.getBoundingClientRect().right ?? row.right;
    setPos({ left: edge + 8, top: row.top + row.height / 2 });
  }, [open, anchorRef]);

  // A scroll moves the row away from the card: close rather than float.
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener('scroll', close, true);
    return () => window.removeEventListener('scroll', close, true);
  }, [open]);

  return createPortal(
    <AnimatePresence>
      {open && pos && (
        <motion.div
          className="sd-tooltip"
          role="tooltip"
          style={{ left: pos.left, top: pos.top }}
          initial={{ opacity: 0, x: -4, y: '-50%' }}
          animate={{ opacity: 1, x: 0, y: '-50%' }}
          exit={{ opacity: 0, transition: { duration: 0.1 } }}
          transition={{ duration: 0.14, ease: 'easeOut' }}
        >
          <div className="sd-tooltip__title">{title}</div>
          {subtitle && <div className="sd-tooltip__subtitle">{subtitle}</div>}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
