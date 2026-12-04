import {
  useCallback, useEffect, useLayoutEffect, useRef, useState,
  type KeyboardEvent, type ReactNode, type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { scaled } from '../../styles/scale';

/** Closest a popover comes to the window's edge. */
const MARGIN = 8; // design px between a popover and the window's edge

export type PopoverPlacement = 'bottom-start' | 'bottom-end' | 'right-start';
export type PopoverCloseReason = 'outside' | 'escape' | 'tab' | 'select';

export type PopoverProps = {
  /** The element it opens from. Clicks on it don't count as "outside". */
  anchorRef: RefObject<HTMLElement | null>;
  open: boolean;
  onClose: (reason: PopoverCloseReason) => void;
  /** Below the anchor (lined up with its left or right edge), or beside it. */
  placement?: PopoverPlacement;
  /** Gap between the anchor and the popover. */
  offset?: number;
  /** Beside placement only: moves it up so its first item lines up with the anchor. */
  alignOffset?: number;
  className?: string;
  role?: string;
  'aria-label'?: string;
  /** A selector for what gets focus on open; otherwise the popover itself. */
  initialFocus?: string;
  onKeyDown?: (e: KeyboardEvent<HTMLDivElement>) => void;
  children: ReactNode;
};

type Pos = { left: number; top: number };

function place(a: DOMRect, w: number, h: number, placement: PopoverPlacement, offset: number, alignOffset: number): Pos {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const edge = scaled(MARGIN);
  let left: number;
  let top: number;
  if (placement === 'right-start') {
    left = a.right + offset;
    if (left + w > vw - edge) left = a.left - offset - w; // no room on the right: open to the left
    top = a.top - alignOffset;
  } else {
    left = placement === 'bottom-start' ? a.left : a.right - w;
    top = a.bottom + offset;
    if (top + h > vh - edge && a.top - offset - h >= edge) top = a.top - offset - h; // no room below: open above
  }
  left = Math.min(Math.max(left, edge), vw - w - edge);
  top = Math.min(Math.max(top, edge), vh - h - edge);
  return { left, top };
}

/** Items the arrow keys move between, in order. */
export const MENU_ITEM = '[data-menu-item]:not([disabled])';

function moveFocus(root: HTMLElement, key: string) {
  const items = [...root.querySelectorAll<HTMLElement>(MENU_ITEM)];
  if (!items.length) return;
  const i = items.indexOf(document.activeElement as HTMLElement);
  const last = items.length - 1;
  const next =
    key === 'Home' ? 0
    : key === 'End' ? last
    : key === 'ArrowDown' ? (i < 0 || i === last ? 0 : i + 1)
    : i <= 0 ? last : i - 1;
  items[next].focus({ preventScroll: true });
  items[next].scrollIntoView({ block: 'nearest' });
}

/**
 * A floating panel (menus, pickers), rendered in a portal and kept inside the
 * window. Closes on a click outside, Escape or Tab; the arrow keys move
 * between its [data-menu-item] elements.
 */
export function Popover(props: PopoverProps) {
  return createPortal(
    <AnimatePresence>{props.open && <PopoverPanel {...props} />}</AnimatePresence>,
    document.body,
  );
}

function PopoverPanel({
  anchorRef, onClose, placement = 'bottom-start', offset = 5, alignOffset = 0,
  className, role, initialFocus, onKeyDown, children, ...aria
}: PopoverProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<Pos | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const update = useCallback(() => {
    const a = anchorRef.current;
    const el = ref.current;
    if (!a || !el) return;
    setPos(place(a.getBoundingClientRect(), el.offsetWidth, el.offsetHeight, placement, scaled(offset), scaled(alignOffset)));
  }, [anchorRef, placement, offset, alignOffset]);

  useLayoutEffect(update, [update]);

  // Follow the anchor when the page moves, and the panel when its content changes size.
  useEffect(() => {
    const el = ref.current;
    const ro = new ResizeObserver(update);
    if (el) ro.observe(el);
    const onScroll = (e: Event) => {
      if (el && e.target instanceof Node && el.contains(e.target)) return;
      update();
    };
    window.addEventListener('resize', update);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [update]);

  // A press anywhere but the anchor or a popover closes it.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (!t || anchorRef.current?.contains(t) || t.closest?.('[data-sd-popover]')) return;
      onCloseRef.current('outside');
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [anchorRef]);

  // Focus once it has been placed: while it's hidden for measuring it can't take focus.
  const placed = pos !== null;
  const focused = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!placed || !el || focused.current) return;
    focused.current = true;
    const target = initialFocus ? el.querySelector<HTMLElement>(initialFocus) : null;
    (target ?? el).focus({ preventScroll: true });
  }, [placed, initialFocus]);

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented) return;
    const inInput = (e.target as HTMLElement).tagName === 'INPUT';
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      e.stopPropagation();
      onClose(e.key === 'Escape' ? 'escape' : 'tab');
      anchorRef.current?.focus({ preventScroll: true });
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || (!inInput && (e.key === 'Home' || e.key === 'End'))) {
      e.preventDefault();
      e.stopPropagation();
      if (ref.current) moveFocus(ref.current, e.key);
    }
  };

  const beside = placement === 'right-start';
  return (
    <motion.div
      ref={ref}
      data-sd-popover=""
      className={className}
      role={role}
      aria-label={aria['aria-label']}
      tabIndex={-1}
      style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? undefined : 'hidden' }}
      initial={{ opacity: 0, x: beside ? -4 : 0, y: beside ? 0 : -4 }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.1 } }}
      transition={{ duration: 0.14, ease: 'easeOut' }}
      onKeyDown={handleKeyDown}
    >
      {children}
    </motion.div>
  );
}
