import { useCallback, useEffect, useState } from 'react';

/*
 * The person's own words and choices for the app (what to call them, the
 * theme), kept in this browser until there's an account to keep them with,
 * as useStoredSetting keeps the on/off ones. Each has its key and default here.
 */

export const TEXT_SETTINGS = {
  /** Shown on the sidebar's account row. Empty: the account's own name. */
  fullName: { key: 'sd.settings.fullName', fallback: '' },
  /** What answers call the person. */
  callName: { key: 'sd.settings.callName', fallback: '' },
  /** What best describes their work. */
  work: { key: 'sd.settings.work', fallback: '' },
  /** 'light', 'dark' or 'system' (settings/useTheme.ts). */
  theme: { key: 'sd.settings.theme', fallback: 'light' },
  language: { key: 'sd.settings.language', fallback: 'en-US' },
} as const satisfies Record<string, { key: string; fallback: string }>;

export type TextSettingName = keyof typeof TEXT_SETTINGS;

function read(name: TextSettingName): string {
  const { key, fallback } = TEXT_SETTINGS[name];
  try {
    return window.localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

/** A setting's words and their setter, kept across visits, and in step with other tabs and other parts of the page. */
export function useStoredText(name: TextSettingName): [string, (value: string) => void] {
  const [value, setValue] = useState(() => read(name));
  const set = useCallback(
    (next: string) => {
      setValue(next);
      try {
        window.localStorage.setItem(TEXT_SETTINGS[name].key, next);
        // (Only once it's kept: the others read it from storage.)
        window.dispatchEvent(new CustomEvent(EVENT, { detail: name }));
      } catch {
        // Not kept past this session.
      }
    },
    [name],
  );
  useEffect(() => {
    const again = () => setValue(read(name));
    const onStorage = (e: StorageEvent) => e.key === TEXT_SETTINGS[name].key && again();
    const onLocal = (e: Event) => (e as CustomEvent<TextSettingName>).detail === name && again();
    window.addEventListener('storage', onStorage);
    window.addEventListener(EVENT, onLocal);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(EVENT, onLocal);
    };
  }, [name]);
  return [value, set];
}

const EVENT = 'sd-text-setting';
