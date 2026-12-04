import { serverReason } from '../http';
import { browserStorage, type KeyValueStorage } from '../storage';
import { toList, toRuleRecord, toRuleRun, toRuleTemplate, toRulesEvent, toRunsPage } from './records';
import { describeTrigger } from './describe';
import { nextRunOf } from './schedule';
import type { NewRule, RuleChange, RuleRecord, RuleRun, RuleTemplate, RulesEvent, RulesStore, RunRequest } from './types';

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
  const { previewSeen: _seen, ...fields } = change;
  const next: RuleRecord = { ...rule, ...fields, updatedAt: now.toISOString() };
  // Its preview is for the wait before it starts.
  if (next.status !== 'on_hold') delete next.preview;
  if (change.when || change.status) {
    const at = next.status === 'active' ? nextRunOf(next.when, now) : undefined;
    if (at) next.nextRunAt = at;
    else delete next.nextRunAt;
  }
  return next;
}

/**
 * The record for a rule or task the person made. A scheduled task is
 * confirmed as it's made (its form is the confirmation A-004 asks for), so
 * it's active at once. A processor rule waits on hold until the person
 * confirms a preview of its first run (docs/06-rules-and-actions.md: no
 * recurring rule is active before that).
 */
export function newRuleRecord(input: NewRule, now: Date = new Date()): RuleRecord {
  const at = now.toISOString();
  const { model, templateId, ...rest } = input;
  const status = input.kind === 'task' ? 'active' : 'on_hold';
  const next = status === 'active' ? nextRunOf(input.when, now) : undefined;
  return {
    ...rest,
    status,
    ...(status === 'on_hold' ? { statusNote: 'Waiting for you to confirm a preview of its first run' } : {}),
    source: 'self',
    unseen: 0,
    createdBy: templateId ? 'template' : 'user',
    ...(templateId ? { templateId } : {}),
    ...(next ? { nextRunAt: next } : {}),
    ...(input.kind === 'task' && model ? { model } : {}),
    allowed: [],
    connectors: [],
    createdAt: at,
    updatedAt: at,
  };
}

const sentenceCase = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** How many runs a page holds when the page doesn't ask. */
export const RUNS_PAGE = 20;

/** How a stand-in run ends: what it did, why it failed, or what it stops to ask. */
export type RunOutcome =
  | { status: 'succeeded'; summary?: string }
  | { status: 'failed'; error: string }
  | { status: 'waiting'; request: Omit<RunRequest, 'id'> };

const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** An id for a rule the person makes here. */
export const newRuleId = () => newId('rule');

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
  storage = browserStorage(),
}: {
  key?: string;
  /** Where it's kept under `key`: this browser's localStorage unless given (storage.ts). */
  storage?: KeyValueStorage | null;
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
    if (!key || !storage) return memory;
    try {
      const stored = storage.getItem(key);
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
    if (key && storage) {
      try {
        storage.setItem(key, JSON.stringify(kept));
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
      if (delayMs > 0) setTimeout(run, delayMs);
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
    const done: RuleRun =
      end.status === 'failed' ? { ...run, status: 'failed', error: end.error }
      : end.status === 'waiting' ? { ...run, status: 'waiting', request: { id: newId('req'), ...end.request } }
      : { ...run, status: 'succeeded', ...(end.summary ? { summary: end.summary } : {}) };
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
    listRuns: (ruleId, { cursor, limit = RUNS_PAGE } = {}) =>
      later(() => {
        const all = read().runs.filter((r) => r.ruleId === ruleId).sort(byNewest);
        const from = cursor ? Math.max(0, parseInt(cursor, 10) || 0) : 0;
        const runs = all.slice(from, from + limit);
        return { runs, ...(from + limit < all.length ? { next: String(from + limit) } : {}) };
      }),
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
    createRule: (input) =>
      later(() => {
        // Sent again (the same id): the one already kept.
        const kept = read().rules.find((r) => r.id === input.id);
        if (kept) return kept;
        const made = newRuleRecord(input);
        // A stand-in for the backend's preview: one line saying what it would do.
        const rule: RuleRecord =
          made.status === 'on_hold' ? { ...made, preview: { text: `Ready to set up: “${input.text}”, ${sentenceCase(describeTrigger(input.when))}.`, seen: false } } : made;
        save({ rules: [rule] });
        return rule;
      }),
    updateRule: (id, change) =>
      later(() => {
        const was = find(id);
        // As the backend: a rule waiting for its YES starts only once its preview was shown.
        if (was.status === 'on_hold' && was.preview && change.status === 'active' && !change.previewSeen) throw new Error('Look at what it would send first, then start it.');
        const rule = applyChange(was, change);
        save({ rules: [rule] });
        return rule;
      }),
    runNow: (id) =>
      later(() => {
        const rule = find(id);
        if (rule.status === 'on_hold') throw new Error('It runs once you’ve started it.');
        if (read().runs.some((r) => r.ruleId === id && r.status === 'running')) throw new Error('It’s already running.');
        const now = new Date().toISOString();
        const run: RuleRun = { id: newId('run'), ruleId: id, firedAt: now, status: 'running', seen: false };
        save({ runs: [run], rules: [{ ...rule, lastRunAt: now }] });
        setTimeout(() => finish(id, run.id), runMs);
        return run;
      }),
    answerRequest: (ruleId, runId, requestId, answer) =>
      later(() => {
        const kept = read();
        const rule = kept.rules.find((r) => r.id === ruleId);
        const run = kept.runs.find((r) => r.id === runId && r.ruleId === ruleId);
        if (!rule || !run) throw new Error('That run is no longer there.');
        // An answer to an older question isn't taken for this one.
        if (run.status !== 'waiting' || !run.request || run.request.id !== requestId) throw new Error('It isn’t waiting for that answer any more.');
        const { request } = run;
        // It goes on, with or without the action, and is done here at once.
        const { request: _asked, ...rest } = run;
        const done: RuleRun = { ...rest, status: 'succeeded', seen: true, summary: answer === 'deny' ? `Went on without: ${request.detail}` : request.detail };
        const runs = kept.runs.map((r) => (r.id === runId ? done : r));
        const allowed =
          answer === 'always' && !rule.allowed.some((a) => a.integration === request.integration && a.action === request.action)
            ? [...rule.allowed, { id: newId('allow'), integration: request.integration, action: request.action }]
            : rule.allowed;
        save({ runs: [done], rules: [{ ...rule, allowed, unseen: unseenOf(ruleId, runs) }] });
        return done;
      }),
    removeAllowed: (ruleId, allowedId) =>
      later(() => {
        const rule = find(ruleId);
        const kept = { ...rule, allowed: rule.allowed.filter((a) => a.id !== allowedId), updatedAt: new Date().toISOString() };
        save({ rules: [kept] });
        return kept;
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
      const tabs = typeof window !== 'undefined' && storage === browserStorage();
      if (tabs) window.addEventListener('storage', onStorage);
      return () => {
        listeners.delete(onEvent);
        if (tabs) window.removeEventListener('storage', onStorage);
      };
    },
  };
}

/**
 * Keeps rules on the backend, which runs them (on their schedules and
 * events, and when asked to now) and tells the app as they change:
 *
 * - `GET {url}/rules` answers with `{ "rules": [...] }`.
 * - `GET {url}/rule-templates` answers with `{ "templates": [...] }`.
 * - `POST {url}/rules/{id}/seen` marks all of a rule's runs as opened.
 * - `GET {url}/rules/{id}/runs?limit=20&cursor=...` answers with
 *   `{ "runs": [...], "next": "..." }`, newest first; `next` (left out on the
 *   last page) is the cursor for the page after.
 * - `POST {url}/rules/{id}/runs/{runId}/seen` marks one run as opened.
 * - `POST {url}/rules/{id}/runs/{runId}/answer` with
 *   `{ "requestId": "...", "answer": "allow_once" | "always" | "deny" }`
 *   answers a waiting run and answers with `{ "run": {...} }`.
 * - `PATCH {url}/rules/{id}` with a RuleChange answers with `{ "rule": {...} }`.
 * - `DELETE {url}/rules/{id}/allowed/{allowedId}` answers with `{ "rule": {...} }`.
 * - `POST {url}/rules/{id}/run` starts a run now and answers with `{ "run": {...} }`.
 * - A 4xx or 5xx with `{ "error": "..." }` is shown with its reason (409
 *   for a rule that's already running, or a run no longer waiting).
 *
 * The POSTs that start or answer something carry an `Idempotency-Key`, and
 * are sent once more with the same key if the connection drops: the same
 * key twice should be done once.
 *
 * Optionally, `{url}/rules/events` (server-sent events) sends a RulesEvent
 * as `data: {...}` whenever a rule is made, changed (a run wrote new
 * entries, an answer added to its allowed actions) or removed, or a run
 * starts, ends or stops to ask, when `live` is on. If the connection drops
 * and comes back, the page loads again, in case it missed some.
 */
export function createHttpRulesStore({
  url,
  headers,
  credentials,
  live = false,
}: {
  url: string;
  /** Sent with every request (a bearer token). */
  headers?: Record<string, string>;
  /** "include" to send cookies to another origin (and to the events). */
  credentials?: RequestCredentials;
  live?: boolean;
}): RulesStore {
  const base = url.replace(/\/+$/, '');

  const reason = serverReason;

  const send = async (path: string, init: RequestInit = {}, { key }: { key?: string } = {}): Promise<unknown> => {
    const request = () =>
      fetch(`${base}${path}`, {
        ...init,
        ...(credentials ? { credentials } : {}),
        headers: {
          Accept: 'application/json',
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
          ...(key ? { 'Idempotency-Key': key } : {}),
          ...headers,
        },
      });
    let res: Response;
    try {
      res = await request();
    } catch (error) {
      // The connection dropped: once more, if the same request can't be done twice.
      if (!key) throw error;
      res = await request();
    }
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
  const run = (ruleId: string, runId: string) => `${rule(ruleId)}/runs/${encodeURIComponent(runId)}`;
  const listeners = new Set<(event: RulesEvent) => void>();
  let source: EventSource | null = null;

  return {
    listRules: async () => readRules(await get('/rules')),
    listTemplates: async () => toList(await get('/rule-templates'), 'templates', toRuleTemplate),
    markSeen: async (id) => {
      await send(`${rule(id)}/seen`, { method: 'POST' });
    },
    listRuns: async (ruleId, { cursor, limit = RUNS_PAGE } = {}) => {
      const query = new URLSearchParams({ limit: String(limit), ...(cursor ? { cursor } : {}) });
      const page = toRunsPage(await get(`${rule(ruleId)}/runs?${query}`));
      return { ...page, runs: page.runs.sort(byNewest) };
    },
    markRunSeen: async (ruleId, runId) => {
      await send(`${run(ruleId, runId)}/seen`, { method: 'POST' });
    },
    createRule: async (input) => one(await send('/rules', { method: 'POST', body: JSON.stringify(input) }, { key: input.id }), 'rule', toRuleRecord),
    updateRule: async (id, change) => one(await send(rule(id), { method: 'PATCH', body: JSON.stringify(change) }), 'rule', toRuleRecord),
    runNow: async (id) => one(await send(`${rule(id)}/run`, { method: 'POST' }, { key: newId('key') }), 'run', toRuleRun),
    answerRequest: async (ruleId, runId, requestId, answer) =>
      one(
        await send(`${run(ruleId, runId)}/answer`, { method: 'POST', body: JSON.stringify({ requestId, answer }) }, { key: newId('key') }),
        'run',
        toRuleRun,
      ),
    removeAllowed: async (ruleId, allowedId) =>
      one(await send(`${rule(ruleId)}/allowed/${encodeURIComponent(allowedId)}`, { method: 'DELETE' }), 'rule', toRuleRecord),
    // One stream, shared by every listener (the list and a rule's runs): opened with the first, closed with the last.
    // A browser keeps six connections to a server; each stream holds one for as long as it's open.
    subscribe: live
      ? (onEvent) => {
          listeners.add(onEvent);
          if (!source) {
            const opened = new EventSource(`${base}/rules/events`, { withCredentials: credentials === 'include' });
            source = opened;
            let dropped = false;
            const tell = (event: RulesEvent) => listeners.forEach((l) => l(event));
            opened.onerror = () => {
              dropped = true;
            };
            opened.onopen = () => {
              if (dropped) tell({ type: 'resync' });
              dropped = false;
            };
            opened.onmessage = (e: MessageEvent<string>) => {
              try {
                const event = toRulesEvent(JSON.parse(e.data));
                if (event) tell(event);
              } catch {
                // Not an event: ignored.
              }
            };
          }
          return () => {
            listeners.delete(onEvent);
            if (listeners.size === 0) {
              source?.close();
              source = null;
            }
          };
        }
      : undefined,
  };
}
