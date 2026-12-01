import { toList, toRuleRecord, toRuleTemplate, toRulesEvent } from './records';
import type { RuleRecord, RuleTemplate, RulesEvent, RulesStore } from './types';

/*
 * Where rules and scheduled tasks are kept. Both stores answer the same
 * RulesStore, so the Rules page doesn't change when the place does:
 *
 * - On this device: createLocalRulesStore, in memory or localStorage.
 * - The backend: createHttpRulesStore, below.
 */

function readRules(v: unknown): RuleRecord[] {
  return toList(v, 'rules', toRuleRecord);
}

/** A store on this device, which the app (or a stand-in run) also adds entries to. */
export type LocalRulesStore = RulesStore & {
  saveRule: (rule: RuleRecord) => Promise<void>;
  removeRule: (id: string) => Promise<void>;
};

/**
 * Keeps rules on this device: in localStorage under `key`, or only in memory
 * without one. Templates come with the app (`templates`).
 */
export function createLocalRulesStore({
  key,
  seed = [],
  templates = [],
  delayMs = 0,
}: {
  key?: string;
  /** What a device that has nothing kept yet starts with. */
  seed?: RuleRecord[];
  templates?: RuleTemplate[];
  /** A pause before each answer, to try the page as it would be with a slower store. */
  delayMs?: number;
} = {}): LocalRulesStore {
  let memory = [...seed];
  const listeners = new Set<(event: RulesEvent) => void>();

  const read = (): RuleRecord[] => {
    if (!key) return memory;
    try {
      const stored = window.localStorage.getItem(key);
      if (stored !== null) return readRules(JSON.parse(stored));
    } catch {
      // Unreadable or unavailable: what's in memory.
    }
    return memory;
  };

  const write = (rules: RuleRecord[], event: RulesEvent) => {
    memory = rules;
    if (key) {
      try {
        window.localStorage.setItem(key, JSON.stringify({ rules }));
      } catch {
        // Not kept past this session.
      }
    }
    listeners.forEach((listener) => listener(event));
  };

  const later = <T>(value: () => T): Promise<T> =>
    new Promise((resolve, reject) => {
      const run = () => {
        try {
          resolve(value());
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      };
      if (delayMs > 0) window.setTimeout(run, delayMs);
      else queueMicrotask(run);
    });

  const save = (rule: RuleRecord) => {
    const rules = read();
    write([...rules.filter((r) => r.id !== rule.id), rule], { type: 'rule', rule });
  };

  return {
    listRules: () => later(() => [...read()]),
    listTemplates: () => later(() => [...templates]),
    markSeen: (id) =>
      later(() => {
        const rule = read().find((r) => r.id === id);
        if (rule && rule.unseen > 0) save({ ...rule, unseen: 0 });
      }),
    saveRule: (rule) => later(() => save(rule)),
    removeRule: (id) =>
      later(() => {
        write(read().filter((r) => r.id !== id), { type: 'rule.removed', id });
      }),
    subscribe: (onEvent) => {
      listeners.add(onEvent);
      // Another tab or window of the app changed them: told as each rule again.
      const onStorage = (e: StorageEvent) => {
        if (!key || e.key !== key) return;
        read().forEach((rule) => onEvent({ type: 'rule', rule }));
      };
      window.addEventListener('storage', onStorage);
      return () => {
        listeners.delete(onEvent);
        window.removeEventListener('storage', onStorage);
      };
    },
  };
}

/**
 * Keeps rules on the backend:
 *
 * - `GET {url}/rules` answers with `{ "rules": [...] }`.
 * - `GET {url}/rule-templates` answers with `{ "templates": [...] }`.
 * - `POST {url}/rules/{id}/seen` marks a rule's entries as opened.
 * - A 4xx or 5xx with `{ "error": "..." }` is shown with its reason.
 *
 * Optionally, `{url}/rules/events` (server-sent events) sends a RulesEvent
 * as `data: {...}` whenever a rule is made, changed (a run wrote new
 * entries) or removed, when `live` is on.
 */
export function createHttpRulesStore({ url, headers, live = false }: { url: string; headers?: Record<string, string>; live?: boolean }): RulesStore {
  const base = url.replace(/\/+$/, '');

  const reason = async (res: Response): Promise<string> => {
    try {
      const body: unknown = await res.json();
      if (typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string') return body.error;
    } catch {
      // No reason given.
    }
    return `The server answered ${res.status}.`;
  };

  const get = async (path: string): Promise<unknown> => {
    const res = await fetch(`${base}${path}`, { headers: { Accept: 'application/json', ...headers } });
    if (!res.ok) throw new Error(await reason(res));
    return res.json();
  };

  return {
    listRules: async () => readRules(await get('/rules')),
    listTemplates: async () => toList(await get('/rule-templates'), 'templates', toRuleTemplate),
    markSeen: async (id) => {
      const res = await fetch(`${base}/rules/${encodeURIComponent(id)}/seen`, { method: 'POST', headers: { Accept: 'application/json', ...headers } });
      if (!res.ok) throw new Error(await reason(res));
    },
    subscribe: live
      ? (onEvent) => {
          const source = new EventSource(`${base}/rules/events`);
          source.onmessage = (e: MessageEvent<string>) => {
            try {
              const event = toRulesEvent(JSON.parse(e.data));
              if (event) onEvent(event);
            } catch {
              // Not an event: ignored.
            }
          };
          return () => source.close();
        }
      : undefined,
  };
}
