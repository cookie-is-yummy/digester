import { browserStorage, type KeyValueStorage } from '../storage';
import { applyContextChange, ContextChangeError, EMPTY_CONTEXT, newContextId, pruneHistory, readLine, toContextSnapshot } from './changes';
import { applyProposals, coveredLines, type ProposalOutcome } from './propose';
import type { ContextBackup, ContextChange, ContextChangeBody, ContextHistoryEntry, ContextLine, ContextProposal, ContextSnapshot, ContextStore } from './types';

/*
 * Where the personal context is kept. Both stores answer the same
 * ContextStore, so the app doesn't change when the place does: this device
 * (createLocalContextStore) or the backend (createHttpContextStore).
 */

type Kept = {
  snapshot: ContextSnapshot;
  history: ContextHistoryEntry[];
  backups: (ContextBackup & { snapshot: ContextSnapshot })[];
  /** Changes already made, so one sent again isn't made twice. */
  made: string[];
};

const DAY = 86_400_000;

/** The changes that turn `current` into `target` (a restore, kept as ordinary changes so it shows in the history and can be undone). */
export function changesToMatch(current: ContextSnapshot, target: ContextSnapshot): ContextChangeBody[] {
  const changes: ContextChangeBody[] = [];
  const want = new Map(target.lines.map((l) => [l.id, l]));
  for (const l of current.lines) {
    const t = want.get(l.id);
    if (!t || JSON.stringify(t) !== JSON.stringify(l)) changes.push({ type: 'line.remove', id: l.id });
  }
  const have = new Map(current.lines.map((l) => [l.id, l]));
  for (const t of target.lines) {
    const l = have.get(t.id);
    if (!l || JSON.stringify(t) !== JSON.stringify(l)) changes.push({ type: 'line.restore', line: t });
  }
  if (current.userInput.markdown !== target.userInput.markdown) changes.push({ type: 'input.set', markdown: target.userInput.markdown });
  const keep = new Set(target.neverMention.map((n) => n.id));
  for (const n of current.neverMention) if (!keep.has(n.id)) changes.push({ type: 'never.remove', id: n.id });
  const had = new Set(current.neverMention.map((n) => n.id));
  for (const n of target.neverMention) if (!had.has(n.id)) changes.push({ type: 'never.add', entry: { id: n.id, text: n.text } });
  return changes;
}

export type LocalContextStore = ContextStore & {
  /**
   * The AI's changes, as a chat or task would send them to the backend
   * (propose.ts): for trying the app, and the stand-in backend.
   */
  propose: (proposals: readonly ContextProposal[], by: 'chat' | 'task' | 'mcp') => Promise<{ snapshot: ContextSnapshot; outcomes: ProposalOutcome[] }>;
};

/** Keeps the context in this browser (or any KeyValueStorage), with its history and daily backups. */
export function createLocalContextStore({
  key = 'sd.context.v1',
  seed = EMPTY_CONTEXT,
  storage = browserStorage(),
  now = () => new Date(),
}: {
  key?: string;
  seed?: ContextSnapshot;
  storage?: KeyValueStorage | null;
  now?: () => Date;
} = {}): LocalContextStore {
  let memory: Kept | null = null;
  const listeners = new Set<(s: ContextSnapshot) => void>();

  const read = (): Kept => {
    try {
      const raw = storage?.getItem(key) ?? null;
      if (raw !== null) {
        const parsed = JSON.parse(raw) as Partial<Kept>;
        return {
          snapshot: toContextSnapshot(parsed.snapshot),
          history: Array.isArray(parsed.history) ? parsed.history : [],
          backups: Array.isArray(parsed.backups) ? parsed.backups.map((b) => ({ ...b, snapshot: toContextSnapshot(b.snapshot) })) : [],
          made: Array.isArray(parsed.made) ? parsed.made.slice(-200) : [],
        };
      }
    } catch {
      // Unreadable: what's in memory, or the seed.
    }
    return memory ?? { snapshot: seed, history: [], backups: [], made: [] };
  };

  /** Keeps it, within the person's settings: history pruned, a backup a day, old backups gone. */
  const write = (kept: Kept) => {
    const at = now();
    const { settings } = kept.snapshot;
    let backups = kept.backups.filter((b) => settings.backups.keepDays > 0 && at.getTime() - new Date(b.at).getTime() < settings.backups.keepDays * DAY);
    const lastDaily = backups.find((b) => !b.label);
    if (settings.backups.keepDays > 0 && (!lastDaily || at.getTime() - new Date(lastDaily.at).getTime() >= DAY)) {
      backups = [{ id: newContextId('bak'), at: at.toISOString(), lines: kept.snapshot.lines.length, snapshot: kept.snapshot }, ...backups];
    }
    const next: Kept = { ...kept, history: pruneHistory(kept.history, settings, at), backups };
    memory = next;
    try {
      storage?.setItem(key, JSON.stringify(next));
    } catch {
      // Not kept past this session.
    }
    return next;
  };

  const record = (kept: Kept, entries: Omit<ContextHistoryEntry, 'id'>[]): ContextHistoryEntry[] =>
    kept.snapshot.settings.history.on ? [...entries.map((e) => ({ ...e, id: newContextId('ccg') })).reverse(), ...kept.history] : kept.history;

  const announce = (snapshot: ContextSnapshot) => listeners.forEach((l) => l(snapshot));

  const apply = (change: ContextChange): ContextSnapshot => {
    const kept = read();
    if (kept.made.includes(change.changeId)) return kept.snapshot;
    const result = applyContextChange(kept.snapshot, change);
    let snapshot = result.snapshot;
    const history = [...result.history];
    // A new never-mention entry takes out the AI's lines it covers.
    for (const body of change.changes) {
      if (body.type !== 'never.add') continue;
      const entry = snapshot.neverMention.find((n) => n.id === body.entry.id);
      if (!entry) continue;
      for (const l of coveredLines(snapshot, entry)) {
        snapshot = { ...snapshot, lines: snapshot.lines.filter((x) => x.id !== l.id) };
        history.push({ op: 'remove', lineId: l.id, section: l.section, before: l.text, by: 'task', at: change.at });
      }
    }
    const erase = change.changes.some((c) => c.type === 'history.clear');
    write({ ...kept, snapshot, history: erase ? [] : record(kept, history), made: [...kept.made, change.changeId].slice(-200) });
    return snapshot;
  };

  const later = <T>(run: () => T): Promise<T> =>
    new Promise((resolve, reject) =>
      queueMicrotask(() => {
        try {
          resolve(run());
        } catch (e) {
          reject(e instanceof Error ? e : new Error(String(e)));
        }
      }),
    );

  return {
    load: () => later(() => write(read()).snapshot),
    apply: (change) => later(() => apply(change)),
    subscribe: (onChange) => {
      listeners.add(onChange);
      const onStorage = (e: StorageEvent) => {
        if (e.key === key) onChange(read().snapshot);
      };
      const own = typeof window !== 'undefined' && storage === browserStorage();
      if (own) window.addEventListener('storage', onStorage);
      return () => {
        listeners.delete(onChange);
        if (own) window.removeEventListener('storage', onStorage);
      };
    },
    history: ({ limit = 50, before } = {}) =>
      later(() => {
        const all = read().history;
        const start = before ? all.findIndex((e) => e.id === before) + 1 : 0;
        const entries = all.slice(start, start + limit);
        return { entries, ...(start + limit < all.length ? { next: entries.at(-1)?.id } : {}) };
      }),
    backups: () => later(() => read().backups.map(({ snapshot: _, ...b }) => b)),
    restore: (backupId) =>
      later(() => {
        const kept = read();
        const backup = kept.backups.find((b) => b.id === backupId);
        if (!backup) throw new ContextChangeError('That backup is no longer kept.');
        // What's there now is kept first, so the restore can itself be undone.
        const before = { id: newContextId('bak'), at: now().toISOString(), lines: kept.snapshot.lines.length, label: 'Before restoring', snapshot: kept.snapshot };
        write({ ...kept, backups: [before, ...kept.backups] });
        const snapshot = apply({ changeId: newContextId('change'), at: now().toISOString(), changes: changesToMatch(kept.snapshot, backup.snapshot) });
        announce(snapshot);
        return snapshot;
      }),
    propose: (proposals, by) =>
      later(() => {
        const kept = read();
        const result = applyProposals(kept.snapshot, proposals, { by, at: now().toISOString() });
        write({ ...kept, snapshot: result.snapshot, history: record(kept, result.history) });
        announce(result.snapshot);
        return { snapshot: result.snapshot, outcomes: result.outcomes };
      }),
  };
}

/**
 * Keeps the context on the backend:
 *
 * - `GET {url}` answers with the snapshot (ContextSnapshot as JSON).
 * - `POST {url}/changes` sends a ContextChange: `{ changeId, at, changes: [...] }`.
 *   Any 2xx counts as kept, all of it; a body, if any, is the snapshot after
 *   it. A 4xx with `{ "error": "..." }` keeps none of it, and the reason is
 *   shown. The same `changeId` sent twice should be made once.
 * - `GET {url}/events` (when `live`): the snapshot again as server-sent
 *   events whenever it changes elsewhere (a chat wrote a line).
 * - `GET {url}/history?limit=50&before={id}` answers `{ "entries": [...], "next": "…" }`, newest first.
 * - `GET {url}/backups` answers `{ "backups": [...] }`, newest first.
 * - `POST {url}/backups/{id}/restore` puts one back and answers with the snapshot after it.
 *
 * The AI's changes don't come through here: chats, tasks and MCP propose
 * them on the backend (propose.ts is the reference).
 */
export function createHttpContextStore({ url, headers, live = false }: { url: string; headers?: Record<string, string>; live?: boolean }): ContextStore {
  const base = url.replace(/\/+$/, '');
  const reason = async (res: Response): Promise<string> => {
    try {
      const body: unknown = await res.json();
      if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') return body.error;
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
  const post = async (path: string, body?: unknown): Promise<unknown> => {
    const res = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!res.ok) throw new Error(await reason(res));
    const text = await res.text();
    return text.trim() ? JSON.parse(text) : undefined;
  };

  return {
    load: async () => toContextSnapshot(await get('')),
    apply: async (change) => {
      const after = await post('/changes', change);
      return after === undefined ? undefined : toContextSnapshot(after);
    },
    subscribe: live
      ? (onChange) => {
          const source = new EventSource(`${base}/events`);
          source.onmessage = (e: MessageEvent<string>) => {
            try {
              onChange(toContextSnapshot(JSON.parse(e.data)));
            } catch {
              // Not a snapshot: ignored.
            }
          };
          return () => source.close();
        }
      : undefined,
    history: async ({ limit = 50, before } = {}) => {
      const raw = (await get(`/history?${new URLSearchParams({ limit: String(limit), ...(before ? { before } : {}) })}`)) as { entries?: unknown; next?: unknown };
      const entries = Array.isArray(raw.entries) ? (raw.entries as ContextHistoryEntry[]).filter((e) => e && typeof e.id === 'string' && typeof e.at === 'string') : [];
      return { entries, ...(typeof raw.next === 'string' ? { next: raw.next } : {}) };
    },
    backups: async () => {
      const raw = (await get('/backups')) as { backups?: unknown };
      return Array.isArray(raw.backups) ? (raw.backups as ContextBackup[]).filter((b) => b && typeof b.id === 'string' && typeof b.at === 'string') : [];
    },
    restore: async (id) => toContextSnapshot(await post(`/backups/${encodeURIComponent(id)}/restore`)),
  };
}

/** A line as it was, for undo (a copy, so later changes don't reach it). */
export const lineSnapshot = (l: ContextLine): ContextLine => readLine(JSON.parse(JSON.stringify(l))) ?? l;
