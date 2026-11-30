import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useTooltipOpen } from './useTooltipOpen';
import './Tooltip.css';
import { rem, scaled } from '../../styles/scale';

/** Closest a tooltip comes to the window's edge. */
const EDGE = 8;

export type TooltipProps = {
  /** The element the tooltip describes. */
  anchorRef: RefObject<HTMLElement | null>;
  /** Whether the anchor is hovered or keyboard-focused. */
  engaged: boolean;
  /** What the feature does, e.g. "Dictation". */
  label: string;
  /** Above the anchor (the default), or below it for buttons at the top of the window. */
  placement?: 'above' | 'below';
};

/**
 * A small container above a button that names what it does. Rendered in a
 * portal, centred over the anchor, so nothing clips it.
 */
export function Tooltip({ anchorRef, engaged, label, placement = 'above' }: TooltipProps) {
  const open = useTooltipOpen(engaged);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open || !anchorRef.current) return;
    const r = anchorRef.current.getBoundingClientRect();
    setPos({ left: r.left + r.width / 2, top: placement === 'below' ? r.bottom : r.top });
  }, [open, anchorRef, placement]);

  // Keep it inside the window: near an edge, slide it along instead of cutting it off.
  useLayoutEffect(() => {
    const tip = tipRef.current;
    if (!open || !pos || !tip) return;
    const half = tip.offsetWidth / 2;
    const edge = scaled(EDGE);
    const left = Math.min(Math.max(pos.left, half + edge), window.innerWidth - half - edge);
    if (Math.abs(left - pos.left) > 0.5) setPos({ ...pos, left });
  }, [open, pos]);

  return createPortal(
    <AnimatePresence>
      {open && pos && (
        <motion.div
          ref={tipRef}
          className="sd-hint"
          role="tooltip"
          style={{ left: pos.left, top: pos.top }}
          initial={{ opacity: 0, x: '-50%', y: placement === 'below' ? rem(3.38) : `calc(-100% - ${rem(3.38)})` }}
          animate={{ opacity: 1, x: '-50%', y: placement === 'below' ? rem(6.76) : `calc(-100% - ${rem(6.76)})` }}
          exit={{ opacity: 0, transition: { duration: 0.1 } }}
          transition={{ duration: 0.14, ease: 'easeOut' }}
        >
          {label}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
