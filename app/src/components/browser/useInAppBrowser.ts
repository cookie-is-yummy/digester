import { useCallback, useMemo, useState } from 'react';

/**
 * The in-app browser's state: whether its panel is open, and the pages it
 * has been sent to, with back and forward. Only pages opened from the app or
 * typed in the address bar are in this history: a link clicked inside a site
 * stays inside its frame.
 */
export type InAppBrowser = {
  open: boolean;
  setOpen: (open: boolean) => void;
  toggle: () => void;
  /** The page showing, or null before anything has been opened. */
  url: string | null;
  canGoBack: boolean;
  canGoForward: boolean;
  /** Goes to a page (dropping anything "forward" of here), and opens the panel. */
  navigate: (url: string) => void;
  back: () => void;
  forward: () => void;
  reload: () => void;
  /** Changes on every load, reloads included: a key for the frame. */
  loadKey: number;
};

export function useInAppBrowser(): InAppBrowser {
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState<{ entries: string[]; index: number }>({ entries: [], index: -1 });
  const [loadKey, setLoadKey] = useState(0);
  const bump = () => setLoadKey((k) => k + 1);

  const navigate = useCallback((url: string) => {
    setHistory((h) => {
      if (h.entries[h.index] === url) return h; // the same page again: just reload it
      const entries = [...h.entries.slice(0, h.index + 1), url];
      return { entries, index: entries.length - 1 };
    });
    bump();
    setOpen(true);
  }, []);
  const step = useCallback((by: number) => {
    setHistory((h) => {
      const index = h.index + by;
      return index < 0 || index >= h.entries.length ? h : { ...h, index };
    });
    bump();
  }, []);
  const back = useCallback(() => step(-1), [step]);
  const forward = useCallback(() => step(1), [step]);
  const reload = useCallback(() => bump(), []);
  const toggle = useCallback(() => setOpen((o) => !o), []);

  return useMemo(
    () => ({
      open,
      setOpen,
      toggle,
      url: history.entries[history.index] ?? null,
      canGoBack: history.index > 0,
      canGoForward: history.index < history.entries.length - 1,
      navigate,
      back,
      forward,
      reload,
      loadKey,
    }),
    [open, toggle, history, navigate, back, forward, reload, loadKey],
  );
}

/**
 * What was typed in the address bar, as a URL: "nytimes.com" becomes
 * "https://nytimes.com". Null if it isn't an address (no dot, spaces, an
 * unsafe scheme).
 */
export function addressToUrl(text: string): string | null {
  const t = text.trim();
  if (!t || /\s/.test(t)) return null;
  const withScheme = /^[a-z][a-z\d+.-]*:/i.test(t) ? t : `https://${t}`;
  try {
    const u = new URL(withScheme);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (!u.hostname.includes('.') && u.hostname !== 'localhost') return null;
    return u.href;
  } catch {
    return null;
  }
}
