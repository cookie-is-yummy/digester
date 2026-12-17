import { createContext, useContext, type MouseEvent } from 'react';

/** Opens a link inside the app (the in-app browser). */
export type OpenLink = (url: string) => void;

const LinkOpenerContext = createContext<OpenLink | null>(null);

/** Links under it open in the app instead of a new tab. */
export const LinkOpenerProvider = LinkOpenerContext.Provider;

/** The app's link opener, if there is one. */
export function useOpenLink(): OpenLink | null {
  return useContext(LinkOpenerContext);
}

/**
 * Props for an <a> to a source: a plain click opens it in the in-app browser;
 * a click with a modifier key, a middle click, or "Open in new tab" still
 * goes out, as a normal link. With no in-app browser it is a normal link.
 */
export function useInAppLink(url: string) {
  const open = useOpenLink();
  return {
    href: url,
    target: '_blank',
    rel: 'noopener noreferrer',
    onClick: (e: MouseEvent<HTMLElement>) => {
      if (!open || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      open(url);
    },
  };
}
