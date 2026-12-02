import { useCallback, useMemo, useState } from 'react';

/**
 * The in-app browser's state: whether its panel is open, and its tabs, each
 * with the pages it has been sent to, and back and forward. Only pages opened
 * from the app or typed in the address bar are in a tab's history: a link
 * clicked inside a site stays inside its frame.
 *
 * A panel without a tab strip (the chat's) only ever uses the tab showing.
 */
export type BrowserTab = {
  id: string;
  /** The page showing in it, or null for a new tab. */
  url: string | null;
  /** Changes on every load, reloads included: a key for its frame. */
  loadKey: number;
};

export type InAppBrowser = {
  open: boolean;
  setOpen: (open: boolean) => void;
  toggle: () => void;
  /** The showing tab's page, or null before anything has been opened in it. */
  url: string | null;
  canGoBack: boolean;
  canGoForward: boolean;
  /** Goes to a page in the showing tab (dropping anything "forward" of here), and opens the panel. */
  navigate: (url: string) => void;
  back: () => void;
  forward: () => void;
  reload: () => void;
  /** The showing tab's load key. */
  loadKey: number;
  tabs: readonly BrowserTab[];
  activeTab: string;
  /** Opens a tab (with a page, or empty) beside the showing one, shows it, and opens the panel. */
  newTab: (url?: string) => void;
  selectTab: (id: string) => void;
  /** Closes a tab; closing the last leaves one empty tab. */
  closeTab: (id: string) => void;
};

type TabState = { id: string; entries: string[]; index: number; loadKey: number };

let tabCount = 0;
const blank = (url?: string): TabState => ({ id: `tab${++tabCount}`, entries: url ? [url] : [], index: url ? 0 : -1, loadKey: 0 });

export function useInAppBrowser(): InAppBrowser {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<{ tabs: TabState[]; active: string }>(() => {
    const t = blank();
    return { tabs: [t], active: t.id };
  });

  const withActive = useCallback((change: (t: TabState) => TabState) => {
    setState((s) => ({ ...s, tabs: s.tabs.map((t) => (t.id === s.active ? change(t) : t)) }));
  }, []);

  const navigate = useCallback(
    (url: string) => {
      withActive((t) => {
        if (t.entries[t.index] === url) return { ...t, loadKey: t.loadKey + 1 }; // the same page again: just reload it
        const entries = [...t.entries.slice(0, t.index + 1), url];
        return { ...t, entries, index: entries.length - 1, loadKey: t.loadKey + 1 };
      });
      setOpen(true);
    },
    [withActive],
  );
  const step = useCallback(
    (by: number) =>
      withActive((t) => {
        const index = t.index + by;
        return index < 0 || index >= t.entries.length ? t : { ...t, index, loadKey: t.loadKey + 1 };
      }),
    [withActive],
  );
  const back = useCallback(() => step(-1), [step]);
  const forward = useCallback(() => step(1), [step]);
  const reload = useCallback(() => withActive((t) => ({ ...t, loadKey: t.loadKey + 1 })), [withActive]);
  const toggle = useCallback(() => setOpen((o) => !o), []);

  const newTab = useCallback((url?: string) => {
    const t = blank(url);
    setState((s) => {
      const at = s.tabs.findIndex((x) => x.id === s.active) + 1;
      return { tabs: [...s.tabs.slice(0, at), t, ...s.tabs.slice(at)], active: t.id };
    });
    setOpen(true);
  }, []);
  const selectTab = useCallback((id: string) => setState((s) => (s.tabs.some((t) => t.id === id) ? { ...s, active: id } : s)), []);
  const closeTab = useCallback((id: string) => {
    setState((s) => {
      const at = s.tabs.findIndex((t) => t.id === id);
      if (at < 0) return s;
      const tabs = s.tabs.filter((t) => t.id !== id);
      if (!tabs.length) {
        const t = blank();
        return { tabs: [t], active: t.id };
      }
      // Closing the showing tab shows the one after it (or before, at the end).
      return { tabs, active: s.active === id ? tabs[Math.min(at, tabs.length - 1)].id : s.active };
    });
  }, []);

  const active = state.tabs.find((t) => t.id === state.active) ?? state.tabs[0];
  const tabs = useMemo(() => state.tabs.map((t) => ({ id: t.id, url: t.entries[t.index] ?? null, loadKey: t.loadKey })), [state.tabs]);

  return useMemo(
    () => ({
      open,
      setOpen,
      toggle,
      url: active.entries[active.index] ?? null,
      canGoBack: active.index > 0,
      canGoForward: active.index < active.entries.length - 1,
      navigate,
      back,
      forward,
      reload,
      loadKey: active.loadKey,
      tabs,
      activeTab: active.id,
      newTab,
      selectTab,
      closeTab,
    }),
    [open, toggle, active, navigate, back, forward, reload, tabs, newTab, selectTab, closeTab],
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
