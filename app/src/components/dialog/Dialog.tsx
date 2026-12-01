import { useEffect, useRef, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { chromeRem } from '../../styles/scale';
import './Dialog.css';

export type DialogProps = {
  open: boolean;
  /** Escape, the close button, or a click outside (unless `dismissable` is false). */
  onClose: () => void;
  title: ReactNode;
  /** Its accessible name, if the title isn't plain text. */
  'aria-label'?: string;
  /** What gets focus when it opens (a selector inside it); otherwise the dialog itself. */
  initialFocus?: string;
  /** A click outside closes it. Off while there are changes that would be lost. */
  dismissable?: boolean;
  /** Its width in design px. */
  width?: number;
  /** Buttons at its foot (Cancel, Save). */
  footer?: ReactNode;
  /** The close button's glyph. */
  closeIcon: ReactNode;
  children: ReactNode;
};

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A dialog over the page: a white card on a dimmed page that fades in and
 * rises 6px, one move. Tab stays inside it; Escape closes it (after any menu
 * open in it), and focus goes back to what opened it.
 */
export function Dialog({
  open, onClose, title, 'aria-label': label, initialFocus, dismissable = true, width = 560, footer, closeIcon, children,
}: DialogProps) {
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const el = ref.current;
    const target = initialFocus ? el?.querySelector<HTMLElement>(initialFocus) : null;
    (target ?? el)?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      // A menu inside it takes Escape first (and stops it here).
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      opener?.focus({ preventScroll: true });
    };
  }, [open, initialFocus]);

  const trapTab = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab' || !ref.current) return;
    const items = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((n) => n.offsetParent !== null);
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="dialog"
          className="sd-dialog"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          onPointerDown={(e) => {
            if (dismissable && e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            ref={ref}
            className="sd-dialog__card"
            role="dialog"
            aria-modal="true"
            aria-label={label ?? (typeof title === 'string' ? title : undefined)}
            tabIndex={-1}
            style={{ '--sd-dialog-width': chromeRem(width) } as CSSProperties}
            initial={{ y: 6 }}
            animate={{ y: 0 }}
            exit={{ y: 6 }}
            transition={{ duration: 0.2, ease: [0.3, 0, 0.2, 1] }}
            onKeyDown={trapTab}
          >
            <header className="sd-dialog__head">
              <h2 className="sd-dialog__title">{title}</h2>
              <button type="button" className="sd-dialog__close" aria-label="Close" onClick={onClose}>
                {closeIcon}
              </button>
            </header>
            <div className="sd-dialog__body sd-scroll">{children}</div>
            {footer && <footer className="sd-dialog__foot">{footer}</footer>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
