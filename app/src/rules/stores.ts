import { toList, toRuleRecord, toRuleRun, toRuleTemplate, toRulesEvent } from './records';
import { nextRunOf } from './schedule';
import type { RuleChange, RuleRecord, RuleRun, RuleTemplate, RulesEvent, RulesStore } from './types';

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

const byNewest = (a: RuleRun, b: RuleRun) => b.firedAt.localeCompare(a.firedAt);

/** A rule with a change made: when it next runs follows its trigger and whether it's on. */
export function applyChange(rule: RuleRecord, change: RuleChange, now: Date = new Date()): RuleRecord {
  const next = { ...rule, ...change, updatedAt: now.toISOString() };
  if (change.when || change.status) {
    const at = next.status === 'active' ? nextRunOf(next.when, now) : undefined;
    if (at) next.nextRunAt = at;
    else delete next.nextRunAt;
  }
  return next;
}

/** How a stand-in run ends: what it did, or why it failed. */
export type RunOutcome = { status: 'succeeded'; summary?: string } | { status: 'failed'; error: string };

/** A store on this device, which the app (or a stand-in run) also adds entries to. */
export type LocalRulesStore = RulesStore & {
  saveRule: (rule: RuleRecord) => Promise<void>;
  removeRule: (id: string) => Promise<void>;
};

/**
 * Keeps rules and their runs on this device: in localStorage under `key`,
 * or only in memory without one. Templates come with the app (`templates`).
 * "Run now" is played out here: the run starts, and `runMs` later ends as
 * `outcome` says.
 */
export function createLocalRulesStore({
  key,
  seed = [],
  runs: seedRuns = [],
  templates = [],
  delayMs = 0,
  runMs = 1800,
  outcome = () => ({ status: 'succeeded' }),
}: {
  key?: string;
  /** What a device that has nothing kept yet starts with. */
  seed?: RuleRecord[];
  runs?: RuleRun[];
  templates?: RuleTemplate[];
  /** A pause before each answer, to try the page as it would be with a slower store. */
  delayMs?: number;
  /** How long a run started with "Run now" takes. */
  runMs?: number;
  outcome?: (rule: RuleRecord) => RunOutcome;
} = {}): LocalRulesStore {
  type Kept = { rules: RuleRecord[]; runs: RuleRun[] };
  let memory: Kept = { rules: [...seed], runs: [...seedRuns] };
  const listeners = new Set<(event: RulesEvent) => void>();

  const read = (): Kept => {
    if (!key) return memory;
    try {
      const stored = window.localStorage.getItem(key);
      if (stored !== null) {
        const v: unknown = JSON.parse(stored);
        return { rules: readRules(v), runs: toList(v, 'runs', toRuleRun) };
      }
    } catch {
      // Unreadable or unavailable: what's in memory.
    }
    return memory;
  };

  const write = (kept: Kept, events: RulesEvent[]) => {
    memory = kept;
    if (key) {
      try {
        window.localStorage.setItem(key, JSON.stringify(kept));
      } catch {
        // Not kept past this session.
      }
    }
    events.forEach((event) => listeners.forEach((listener) => listener(event)));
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

  const find = (id: string): RuleRecord => {
    const rule = read().rules.find((r) => r.id === id);
    if (!rule) throw new Error('That rule is no longer there.');
    return rule;
  };

  /** Keeps rules and runs, each replacing the one with its id, and tells listeners. */
  const save = ({ rules = [], runs = [] }: { rules?: RuleRecord[]; runs?: RuleRun[] }) => {
    const kept = read();
    const ruleIds = new Set(rules.map((r) => r.id));
    const runIds = new Set(runs.map((r) => r.id));
    write(
      {
        rules: [...kept.rules.filter((r) => !ruleIds.has(r.id)), ...rules],
        runs: [...kept.runs.filter((r) => !runIds.has(r.id)), ...runs],
      },
      [...runs.map((run): RulesEvent => ({ type: 'run', run })), ...rules.map((rule): RulesEvent => ({ type: 'rule', rule }))],
    );
  };

  /** A rule's runs that are finished and unopened: what its `unseen` counts. */
  const unseenOf = (ruleId: string, runs: RuleRun[]) => runs.filter((r) => r.ruleId === ruleId && !r.seen && r.status !== 'running').length;

  const finish = (ruleId: string, runId: string) => {
    const kept = read();
    const rule = kept.rules.find((r) => r.id === ruleId);
    const run = kept.runs.find((r) => r.id === runId);
    if (!rule || !run || run.status !== 'running') return;
    const end = outcome(rule);
    const done: RuleRun = end.status === 'failed' ? { ...run, status: 'failed', error: end.error } : { ...run, status: 'succeeded', ...(end.summary ? { summary: end.summary } : {}) };
    const runs = kept.runs.map((r) => (r.id === runId ? done : r));
    save({ runs: [done], rules: [{ ...rule, unseen: unseenOf(ruleId, runs) }] });
  };

  return {
    listRules: () => later(() => [...read().rules]),
    listTemplates: () => later(() => [...templates]),
    markSeen: (id) =>
      later(() => {
        const kept = read();
        const rule = kept.rules.find((r) => r.id === id);
        if (!rule) return;
        const runs = kept.runs.filter((r) => r.ruleId === id && !r.seen && r.status !== 'running').map((r) => ({ ...r, seen: true }));
        if (rule.unseen > 0 || runs.length > 0) save({ rules: [{ ...rule, unseen: 0 }], runs });
      }),
    listRuns: (ruleId) => later(() => read().runs.filter((r) => r.ruleId === ruleId).sort(byNewest)),
    markRunSeen: (ruleId, runId) =>
      later(() => {
        const kept = read();
        const run = kept.runs.find((r) => r.id === runId && r.ruleId === ruleId);
        const rule = kept.rules.find((r) => r.id === ruleId);
        if (!run || run.seen || !rule) return;
        const seen = { ...run, seen: true };
        const runs = kept.runs.map((r) => (r.id === runId ? seen : r));
        save({ runs: [seen], rules: [{ ...rule, unseen: unseenOf(ruleId, runs) }] });
      }),
    updateRule: (id, change) =>
      later(() => {
        const rule = applyChange(find(id), change);
        save({ rules: [rule] });
        return rule;
      }),
    runNow: (id) =>
      later(() => {
        const rule = find(id);
        if (read().runs.some((r) => r.ruleId === id && r.status === 'running')) throw new Error('It’s already running.');
        const now = new Date().toISOString();
        const run: RuleRun = { id: `run_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, ruleId: id, firedAt: now, status: 'running', seen: false };
        save({ runs: [run], rules: [{ ...rule, lastRunAt: now }] });
        window.setTimeout(() => finish(id, run.id), runMs);
        return run;
      }),
    saveRule: (rule) => later(() => save({ rules: [rule] })),
    removeRule: (id) =>
      later(() => {
        const kept = read();
        write({ rules: kept.rules.filter((r) => r.id !== id), runs: kept.runs.filter((r) => r.ruleId !== id) }, [{ type: 'rule.removed', id }]);
      }),
    subscribe: (onEvent) => {
      listeners.add(onEvent);
      // Another tab or window of the app changed them: told as each rule again.
      const onStorage = (e: StorageEvent) => {
        if (!key || e.key !== key) return;
        read().rules.forEach((rule) => onEvent({ type: 'rule', rule }));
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
 * - `GET {url}/rules/{id}/runs` answers with `{ "runs": [...] }`, newest first.
 * - `POST {url}/rules/{id}/runs/{runId}/seen` marks one run as opened.
 * - `PATCH {url}/rules/{id}` with a RuleChange answers with `{ "rule": {...} }`.
 * - `POST {url}/rules/{id}/run` starts a run now and answers with `{ "run": {...} }`.
 * - A 4xx or 5xx with `{ "error": "..." }` is shown with its reason.
 *
 * Optionally, `{url}/rules/events` (server-sent events) sends a RulesEvent
 * as `data: {...}` whenever a rule is made, changed (a run wrote new
 * entries) or removed, or a run starts or ends, when `live` is on.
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

  const send = async (path: string, init: RequestInit = {}): Promise<unknown> => {
    const res = await fetch(`${base}${path}`, {
      ...init,
      headers: { Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...headers },
    });
    if (!res.ok) throw new Error(await reason(res));
    return res.status === 204 ? null : res.json().catch(() => null);
  };
  const get = (path: string) => send(path);
  const one = <T>(v: unknown, key: string, read: (row: unknown) => T | null): T => {
    const record = read(typeof v === 'object' && v !== null && key in v ? (v as Record<string, unknown>)[key] : v);
    if (!record) throw new Error('The server’s answer couldn’t be read.');
    return record;
  };
  const rule = (id: string) => `/rules/${encodeURIComponent(id)}`;

  return {
    listRules: async () => readRules(await get('/rules')),
    listTemplates: async () => toList(await get('/rule-templates'), 'templates', toRuleTemplate),
    markSeen: async (id) => {
      await send(`${rule(id)}/seen`, { method: 'POST' });
    },
    listRuns: async (ruleId) => toList(await get(`${rule(ruleId)}/runs`), 'runs', toRuleRun).sort(byNewest),
    markRunSeen: async (ruleId, runId) => {
      await send(`${rule(ruleId)}/runs/${encodeURIComponent(runId)}/seen`, { method: 'POST' });
    },
    updateRule: async (id, change) => one(await send(rule(id), { method: 'PATCH', body: JSON.stringify(change) }), 'rule', toRuleRecord),
    runNow: async (id) => one(await send(`${rule(id)}/run`, { method: 'POST' }), 'run', toRuleRun),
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
