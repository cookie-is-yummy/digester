import { useEffect } from 'react';
import { TEXT_SETTINGS, useStoredText } from './useStoredText';

/*
 * The theme (Settings › Appearance): light, dark, or the system's. It's set
 * on <html> as data-theme, which tokens.css reads; "Match system" follows the
 * system's as it changes.
 */

export type Theme = 'light' | 'dark' | 'system';

const DARK = '(prefers-color-scheme: dark)';

export function resolveTheme(theme: string): 'light' | 'dark' {
  if (theme === 'dark') return 'dark';
  if (theme === 'system') return typeof window.matchMedia === 'function' && window.matchMedia(DARK).matches ? 'dark' : 'light';
  return 'light';
}

/** Puts a theme on the page now (useTheme does the same once React has the setting). */
export function applyTheme(theme: string) {
  document.documentElement.dataset.theme = resolveTheme(theme);
}

/** Puts the kept theme on the page before the first paint, so a dark page doesn't open light. */
export function applyStoredTheme() {
  try {
    applyTheme(window.localStorage.getItem(TEXT_SETTINGS.theme.key) ?? TEXT_SETTINGS.theme.fallback);
  } catch {
    applyTheme(TEXT_SETTINGS.theme.fallback);
  }
}

/** Keeps the page's theme in step with the setting, and with the system's while it's "Match system". */
export function useTheme() {
  const [theme] = useStoredText('theme');
  useEffect(() => {
    applyTheme(theme);
    if (theme !== 'system' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(DARK);
    const onChange = () => applyTheme(theme);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, [theme]);
}
