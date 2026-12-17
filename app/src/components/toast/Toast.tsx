import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import './Toast.css';

/** A short note that something was done ("Project deleted"). */
export type ToastData = {
  id: string;
  message: string;
  /** 'done': a green tick (the default). 'info': no mark. */
  tone?: 'done' | 'info';
  /** A button in it ("Undo"): pressing it runs, and the note goes. */
  action?: { label: string; onSelect: () => void };
};

/** How long a note stays, unless it's pointed at or focused. */
const STAY_MS = 5000;

let counter = 0;

/**
 * The notes shown at the bottom right, and a way to show one. Each goes by
 * itself after five seconds (not while pointed at), or with its ×.
 */
export function useToasts() {
  const [toasts, setToasts] = useState<ToastData[]>([]);
  const show = useCallback((message: string, tone: ToastData['tone'] = 'done', action?: ToastData['action']) => {
    const id = `toast_${++counter}`;
    // The newest at the bottom; no more than three at once.
    setToasts((ts) => [...ts.slice(-2), { id, message, tone, ...(action ? { action } : {}) }]);
    return id;
  }, []);
  const dismiss = useCallback((id: string) => setToasts((ts) => ts.filter((t) => t.id !== id)), []);
  return { toasts, show, dismiss };
}

function DoneGlyph() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <circle cx="10" cy="10" r="9" fill="var(--sd-flag-ok)" />
      <path d="M6 10.3l2.7 2.6L14 7.4" fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CloseGlyph() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  );
}

function Toast({ toast, onDismiss }: { toast: ToastData; onDismiss: () => void }) {
  const [held, setHeld] = useState(false);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;
  useEffect(() => {
    if (held) return;
    const timer = window.setTimeout(() => onDismissRef.current(), STAY_MS);
    return () => window.clearTimeout(timer);
  }, [held]);
  return (
    <motion.li
      layout="position"
      className="sd-toast"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.16 } }}
      transition={{ duration: 0.24, ease: [0.3, 0, 0.2, 1] }}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      {toast.tone !== 'info' && (
        <span className="sd-toast__mark">
          <DoneGlyph />
        </span>
      )}
      <span className="sd-toast__message">{toast.message}</span>
      {toast.action && (
        <button
          type="button"
          className="sd-toast__action"
          onClick={() => {
            toast.action?.onSelect();
            onDismiss();
          }}
        >
          {toast.action.label}
        </button>
      )}
      <button type="button" className="sd-toast__close" aria-label="Dismiss" onClick={onDismiss}>
        <CloseGlyph />
      </button>
    </motion.li>
  );
}

/**
 * The notes, stacked at the bottom right of the window (Image 2): a white
 * card with the menus' border and shadow, a green tick, the words and a ×.
 * Each rises a little as it comes in and fades as it goes.
 */
export function ToastStack({ toasts, onDismiss }: { toasts: readonly ToastData[]; onDismiss: (id: string) => void }) {
  return createPortal(
    <ol className="sd-toasts" aria-live="polite" aria-label="Notifications">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <Toast key={t.id} toast={t} onDismiss={() => onDismiss(t.id)} />
        ))}
      </AnimatePresence>
    </ol>,
    document.body,
  );
}
