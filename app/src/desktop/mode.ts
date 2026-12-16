/*
 * The desktop build (`vite build --mode desktop`, .env.desktop; search-loop A-063, Proposed).
 *
 * A desktop shell loads this same app and passes each request under /app to the backend it started. Two things
 * differ from the browser's build:
 *  - nothing falls back to a stand-in: a store whose address is missing stops the app with its name, so a person
 *    never sees made-up records as their own;
 *  - there are no demo accounts.
 * Nothing here knows which shell it is. What only a shell can do (open a link in the system's browser, choose a
 * file) stays out of the app until a shell exists: a shell answers `window.open` and new-tab links itself.
 */
const env = import.meta.env;

export const DESKTOP = env.VITE_DESKTOP === '1';
export const STATUS_URL: string | undefined = env.VITE_STATUS_URL || undefined;

/** Every address the desktop build must have. One line per store of backend.ts that has a stand-in. */
const NEEDED = [
  'VITE_STATUS_URL',
  'VITE_CHAT_URL',
  'VITE_FEEDBACK_URL',
  'VITE_FEED_SEARCH_URL',
  'VITE_SUGGESTION_FEEDBACK_URL',
  'VITE_WORKSPACE_URL',
  'VITE_CONTEXT_URL',
  'VITE_PLUGINS_URL',
  'VITE_HISTORY_URL',
  'VITE_TRACKER_URL',
  'VITE_RULES_URL',
  'VITE_USAGE_URL',
  'VITE_SEARCH_URL',
  'VITE_BOARDS_URL',
  'VITE_BOARD_ROUTER_URL',
  'VITE_BOARD_ASK_URL',
  'VITE_BOARD_CHANGE_URL',
  'VITE_SETTINGS_URL',
] as const;

/** The addresses the desktop build lacks, or goes outside the shell for. Empty in the browser's builds. */
export function desktopFaults(values: Record<string, string | undefined> = env): string[] {
  if (values.VITE_DESKTOP !== '1') return [];
  const faults: string[] = [];
  for (const name of NEEDED) {
    const value = values[name];
    if (!value) faults.push(`${name} is not set`);
    else if (!value.startsWith('/app')) faults.push(`${name} must be a path under /app`);
  }
  return faults;
}

/** Stops the desktop build before any store is made, rather than let one start from stand-in records. */
export function requireDesktopStores(): void {
  const faults = desktopFaults();
  if (faults.length) throw new Error(`The desktop build is not complete: ${faults.join('; ')}.`);
}
