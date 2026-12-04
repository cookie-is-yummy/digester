import { browserStorage } from '../storage';
import type { DemoAccount, DemoData } from './types';

/*
 * Which account the app shows: the person's own, or one of the demo
 * accounts (Settings › Demo). The choice is kept in this browser and read
 * once, as the page loads: every store is made from it (backend.ts), so
 * switching loads the page again. A demo keeps what's changed in it on this
 * device, under keys of its own (`sd.demo.<id>.…`), until it's reset.
 *
 * `?account=<id>` in the address opens that account (or `?account=you`), and
 * keeps it, so a demo can be shared as a link.
 */

const KEY = 'sd.account.v1';
/** What the person's own account is called in the choice. */
export const OWN_ACCOUNT = 'you';

/** Every demo account in src/demo/accounts/, in this order first. */
const ORDER = ['art', 'markets', 'streamer'];
const modules = import.meta.glob<Record<string, unknown>>('./accounts/*.ts', { eager: true });
export const DEMO_ACCOUNTS: readonly DemoAccount[] = Object.values(modules)
  .flatMap((m) => Object.values(m))
  .filter((v): v is DemoAccount => typeof v === 'object' && v !== null && 'build' in v && 'id' in v && 'label' in v)
  .sort((a, b) => (ORDER.indexOf(a.id) + 1 || 99) - (ORDER.indexOf(b.id) + 1 || 99));

/** The demo account this page shows, by id, or null for the person's own. */
export function chosenAccount(): string | null {
  const storage = browserStorage();
  let id: string | null = null;
  try {
    const asked = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('account') : null;
    if (asked) {
      storage?.setItem(KEY, asked);
      id = asked;
    } else id = storage?.getItem(KEY) ?? null;
  } catch {
    id = null;
  }
  return id && DEMO_ACCOUNTS.some((a) => a.id === id) ? id : null;
}

let made: DemoData | null | undefined;
/** The demo this page shows, made once (its dates count back from when the page loaded), or null. */
export function activeDemo(): DemoData | null {
  if (made === undefined) {
    const id = chosenAccount();
    made = id ? (DEMO_ACCOUNTS.find((a) => a.id === id)?.build() ?? null) : null;
  }
  return made;
}

/** Where a store keeps a demo's data on this device. */
export const demoKey = (id: string, name: string) => `sd.demo.${id}.${name}`;

/** Load the page again as `id`'s account (OWN_ACCOUNT for the person's own), without the `?account=` that may have opened this one. */
export function switchAccount(id: string): void {
  try {
    browserStorage()?.setItem(KEY, id);
  } catch {
    // Not kept: the page still loads as it was.
  }
  const url = new URL(window.location.href);
  url.searchParams.delete('account');
  window.location.replace(url.href);
}

/** Forget what's changed in demo `id` on this device, so it starts again from its data, and load the page again. */
export function resetDemo(id: string): void {
  try {
    const storage = window.localStorage;
    const prefix = demoKey(id, '');
    for (let i = storage.length - 1; i >= 0; i--) {
      const key = storage.key(i);
      if (key?.startsWith(prefix)) storage.removeItem(key);
    }
  } catch {
    // Nothing kept to forget.
  }
  switchAccount(id);
}
