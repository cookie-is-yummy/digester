/*
 * What the desktop shell gives the app's page (search-loop A-063; desktop/src/preload.cjs): a few named
 * operations and nothing else. Undefined in a browser, and in the checks' stand-in shell.
 */
export type KeyName = 'openai' | 'anthropic' | 'gemini' | 'youtube';
export type KeysStatus = {
  /** Whether each key is set. A key itself never comes back to the page. */
  set: Record<KeyName, boolean>;
  /** `keychain`: sealed by the system and kept. `run`: this computer cannot seal it, so it lasts until the app quits. */
  kept: 'keychain' | 'run';
};
export type DesktopShell = {
  shell: 'electron';
  keys: {
    status: () => Promise<KeysStatus | null>;
    /** Keeps the key and starts the app's server again with it. */
    set: (name: KeyName, value: string) => Promise<KeysStatus | null>;
    clear: (name: KeyName) => Promise<KeysStatus | null>;
  };
};

declare global {
  interface Window {
    digestr?: DesktopShell;
  }
}

export const SHELL: DesktopShell | undefined = typeof window === 'undefined' ? undefined : window.digestr;
