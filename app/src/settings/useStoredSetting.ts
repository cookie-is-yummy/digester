import { useCallback, useEffect, useState } from 'react';

/*
 * The person's own settings for the app, kept in this browser (localStorage)
 * until there is an account to keep them with. Each setting has a key and a
 * default here, so they're all in one place. Storage can be missing or
 * refuse (a private window, blocked site data): the setting then works for
 * the session and starts from its default next time.
 */

export const SETTINGS = {
  /** Videos, songs and episodes in the self-feed start playing as they come into focus. */
  autoplay: { key: 'sd.settings.autoplay', fallback: false },
  /**
   * What imports and answers cost, beside each step (A-013 F19): for watching costs while the app is built. Starts on
   * with VITE_SHOW_COSTS=1; Settings › Developer sets it.
   */
  showCosts: { key: 'sd.settings.showCosts', fallback: import.meta.env.VITE_SHOW_COSTS === '1' },
} as const satisfies Record<string, { key: string; fallback: boolean }>;

export type SettingName = keyof typeof SETTINGS;

function read(name: SettingName): boolean {
  const { key, fallback } = SETTINGS[name];
  try {
    const stored = window.localStorage.getItem(key);
    return stored === null ? fallback : stored === 'true';
  } catch {
    return fallback;
  }
}

function write(name: SettingName, value: boolean): void {
  try {
    window.localStorage.setItem(SETTINGS[name].key, String(value));
    // (Only once it's kept: the others read it from storage.)
    window.dispatchEvent(new CustomEvent(EVENT, { detail: name }));
  } catch {
    // Not kept past this session.
  }
}

/** Tells the other parts of this page that use a setting (the Settings dialog and the feed) that it changed. */
const EVENT = 'sd-setting';

/** A setting and its setter, kept across visits, and in step with other tabs and other parts of the page. */
export function useStoredSetting(name: SettingName): [boolean, (value: boolean) => void] {
  const [value, setValue] = useState(() => read(name));
  const set = useCallback(
    (next: boolean) => {
      setValue(next);
      write(name, next);
    },
    [name],
  );
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === SETTINGS[name].key) setValue(read(name));
    };
    const onLocal = (e: Event) => {
      if ((e as CustomEvent<SettingName>).detail === name) setValue(read(name));
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener(EVENT, onLocal);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(EVENT, onLocal);
    };
  }, [name]);
  return [value, set];
}
