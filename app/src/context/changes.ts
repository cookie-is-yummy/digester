import { isLineSection } from './sections';
import type {
  AiLine,
  ContextActor,
  ContextChange,
  ContextChangeBody,
  ContextEvidence,
  ContextHistoryEntry,
  ContextLine,
  ContextSettings,
  ContextSnapshot,
  ContextSuggestion,
  NeverMentionEntry,
  UserLine,
} from './types';

/*
 * What each of the person's changes does, in one place: the local store
 * keeps the context with it, and useContextDoc shows changes with it before
 * the store confirms them. A backend should do the same (and can be tested
 * against it). The AI's changes go through propose.ts instead.
 */

/** The longest line kept (A-009). */
export const MAX_LINE_LENGTH = 300;
/** The most User input kept. */
export const MAX_INPUT_LENGTH = 20_000;
/** The longest never-mention entry. */
export const MAX_NEVER_LENGTH = 200;
/** About how many lines a section holds before the context manager trims the AI's. */
export const SECTION_CAP = 15;
/** About how many lines one project's memory holds. */
export const PROJECT_CAP = 30;

export class ContextChangeError extends Error {
  override name = 'ContextChangeError';
}

export const DEFAULT_CONTEXT_SETTINGS: ContextSettings = {
  history: { on: true, keepDays: 365, maxEntries: null },
  backups: { keepDays: 30 },
};

export const EMPTY_CONTEXT: ContextSnapshot = {
  lines: [],
  userInput: { markdown: '', version: 0, updatedAt: null },
  neverMention: [],
  suggestions: [],
  settings: DEFAULT_CONTEXT_SETTINGS,
  seenAt: null,
};

/** A new id: `ctu_…` for the person's lines, `ctx_…` for the AI's, `nvm_…`, `ccg_…`. */
export function newContextId(prefix: string): string {
  const random = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${random}`;
}

/** A line's text: one line, trimmed, within the limit. */
export function cleanLineText(value: string): string {
  const text = value.replace(/\s+/g, ' ').trim();
  if (!text) throw new ContextChangeError('A line needs some text.');
  if (text.length > MAX_LINE_LENGTH) throw new ContextChangeError(`A line can be at most ${MAX_LINE_LENGTH} characters.`);
  return text;
}

const line = (snapshot: ContextSnapshot, id: string): ContextLine => {
  const found = snapshot.lines.find((l) => l.id === id);
  if (!found) throw new ContextChangeError('That line is no longer there.');
  return found;
};

const replaceLine = (lines: readonly ContextLine[], id: string, next: ContextLine | null): ContextLine[] =>
  next ? lines.map((l) => (l.id === id ? next : l)) : lines.filter((l) => l.id !== id);

/** An AI line, taken over by the person: theirs from now on, with its evidence. */
function adopt(ai: AiLine, newId: string, text: string, at: string): UserLine {
  return {
    id: newId,
    author: 'person',
    provenance: 'stated',
    replaces: ai.id,
    section: ai.section,
    text,
    position: ai.position,
    projectId: ai.projectId,
    goalId: ai.goalId ?? null,
    themeId: ai.themeId ?? null,
    expiresAt: ai.expiresAt ?? null,
    evidence: ai.evidence,
    version: 1,
    createdAt: at,
    updatedAt: at,
  };
}

/** One change, applied: the context after it, and what the history records. */
function applyOne(snapshot: ContextSnapshot, body: ContextChangeBody, at: string, by: ContextActor): { snapshot: ContextSnapshot; history: Omit<ContextHistoryEntry, 'id'>[] } {
  const record = (entry: Omit<ContextHistoryEntry, 'id' | 'by' | 'at'>) => [{ ...entry, by, at }];
  switch (body.type) {
    case 'line.add': {
      if (!isLineSection(body.line.section)) throw new ContextChangeError('That section isn’t one lines go in.');
      if (snapshot.lines.some((l) => l.id === body.line.id)) return { snapshot, history: [] };
      const text = cleanLineText(body.line.text);
      const added: UserLine = {
        id: body.line.id,
        author: 'person',
        provenance: 'stated',
        section: body.line.section,
        text,
        position: body.line.position,
        projectId: body.line.projectId,
        evidence: [],
        version: 1,
        createdAt: at,
        updatedAt: at,
      };
      return { snapshot: { ...snapshot, lines: [...snapshot.lines, added] }, history: record({ op: 'add', lineId: added.id, section: added.section, after: text }) };
    }
    case 'line.edit': {
      const before = line(snapshot, body.id);
      const text = cleanLineText(body.text);
      if (text === before.text) return { snapshot, history: [] };
      const next: UserLine = before.author === 'ai' ? adopt(before, body.newId, text, at) : { ...before, text, version: before.version + 1, updatedAt: at };
      // A suggestion for a line that changed no longer fits it.
      const suggestions = snapshot.suggestions.filter((s) => s.lineId !== before.id);
      return {
        snapshot: { ...snapshot, lines: replaceLine(snapshot.lines, before.id, next), suggestions },
        history: record({ op: 'update', lineId: next.id, section: next.section, before: before.text, after: text }),
      };
    }
    case 'line.confirm': {
      const before = line(snapshot, body.id);
      if (before.author !== 'ai') return { snapshot, history: [] };
      const next = adopt(before, body.newId, before.text, at);
      return { snapshot: { ...snapshot, lines: replaceLine(snapshot.lines, before.id, next) }, history: record({ op: 'update', lineId: next.id, section: next.section, before: before.text, after: next.text }) };
    }
    case 'line.move': {
      const before = line(snapshot, body.id);
      const section = body.section ?? before.section;
      if (!isLineSection(section)) throw new ContextChangeError('That section isn’t one lines go in.');
      // Moving doesn't make a line the person's: where it sits is theirs to choose either way.
      const next = { ...before, section, position: body.position, version: before.version + 1, updatedAt: at } as ContextLine;
      return { snapshot: { ...snapshot, lines: replaceLine(snapshot.lines, before.id, next) }, history: section !== before.section ? record({ op: 'move', lineId: next.id, section, before: before.section, after: section }) : [] };
    }
    case 'line.project': {
      const before = line(snapshot, body.id);
      if (before.projectId === body.projectId) return { snapshot, history: [] };
      const next = { ...before, projectId: body.projectId, version: before.version + 1, updatedAt: at } as ContextLine;
      return { snapshot: { ...snapshot, lines: replaceLine(snapshot.lines, before.id, next) }, history: record({ op: 'move', lineId: next.id, section: next.section, before: before.projectId ?? 'general', after: body.projectId ?? 'general' }) };
    }
    case 'line.remove': {
      const before = snapshot.lines.find((l) => l.id === body.id);
      if (!before) return { snapshot, history: [] };
      return {
        snapshot: { ...snapshot, lines: replaceLine(snapshot.lines, before.id, null), suggestions: snapshot.suggestions.filter((s) => s.lineId !== before.id) },
        history: record({ op: 'remove', lineId: before.id, section: before.section, before: before.text }),
      };
    }
    case 'line.restore': {
      if (snapshot.lines.some((l) => l.id === body.line.id)) return { snapshot, history: [] };
      const restored = readLine(body.line);
      if (!restored) throw new ContextChangeError('That line can’t be put back.');
      return { snapshot: { ...snapshot, lines: [...snapshot.lines, restored] }, history: record({ op: 'add', lineId: restored.id, section: restored.section, after: restored.text }) };
    }
    case 'input.set': {
      const markdown = body.markdown.replace(/\r\n?/g, '\n').replace(/\s+$/, '');
      if (markdown.length > MAX_INPUT_LENGTH) throw new ContextChangeError(`User input can be at most ${MAX_INPUT_LENGTH.toLocaleString()} characters.`);
      if (markdown === snapshot.userInput.markdown) return { snapshot, history: [] };
      return {
        snapshot: { ...snapshot, userInput: { markdown, version: snapshot.userInput.version + 1, updatedAt: at } },
        history: record({ op: 'input', section: 'user_input', before: snapshot.userInput.markdown, after: markdown }),
      };
    }
    case 'never.add': {
      const text = body.entry.text.replace(/\s+/g, ' ').trim();
      if (!text) throw new ContextChangeError('Say what should never be mentioned.');
      if (text.length > MAX_NEVER_LENGTH) throw new ContextChangeError(`Keep it to ${MAX_NEVER_LENGTH} characters.`);
      if (snapshot.neverMention.some((n) => n.id === body.entry.id || n.text.toLowerCase() === text.toLowerCase())) return { snapshot, history: [] };
      const entry: NeverMentionEntry = { id: body.entry.id, text, createdAt: at };
      return { snapshot: { ...snapshot, neverMention: [...snapshot.neverMention, entry] }, history: record({ op: 'never.add', after: text }) };
    }
    case 'never.remove': {
      const before = snapshot.neverMention.find((n) => n.id === body.id);
      if (!before) return { snapshot, history: [] };
      return { snapshot: { ...snapshot, neverMention: snapshot.neverMention.filter((n) => n.id !== body.id) }, history: record({ op: 'never.remove', before: before.text }) };
    }
    case 'suggestion.accept': {
      const s = snapshot.suggestions.find((x) => x.id === body.id);
      if (!s) throw new ContextChangeError('That suggestion is no longer there.');
      const rest = { ...snapshot, suggestions: snapshot.suggestions.filter((x) => x.id !== s.id) };
      const target = rest.lines.find((l) => l.id === s.lineId);
      if (!target) return { snapshot: rest, history: [] };
      if (s.op === 'remove') return applyOne(rest, { type: 'line.remove', id: target.id }, at, by);
      // Taken by the person, so still theirs: the text changes, and the AI's evidence comes with it.
      const text = cleanLineText(s.text ?? target.text);
      const next = { ...target, text, evidence: [...target.evidence, ...s.evidence], version: target.version + 1, updatedAt: at } as ContextLine;
      return { snapshot: { ...rest, lines: replaceLine(rest.lines, target.id, next) }, history: record({ op: 'update', lineId: target.id, section: target.section, before: target.text, after: text }) };
    }
    case 'suggestion.dismiss':
      return { snapshot: { ...snapshot, suggestions: snapshot.suggestions.filter((x) => x.id !== body.id) }, history: [] };
    case 'settings.set':
      return { snapshot: { ...snapshot, settings: readSettings(body.settings) }, history: [] };
    case 'seen':
      return { snapshot: { ...snapshot, seenAt: at }, history: [] };
    case 'history.clear':
      // The history isn't part of the snapshot: the store erases it.
      return { snapshot, history: [] };
  }
}

/** A change made by the person: every part kept, or none (the first that can't be made says why). */
export function applyContextChange(snapshot: ContextSnapshot, change: ContextChange): { snapshot: ContextSnapshot; history: Omit<ContextHistoryEntry, 'id'>[] } {
  let current = snapshot;
  const history: Omit<ContextHistoryEntry, 'id'>[] = [];
  for (const body of change.changes) {
    const result = applyOne(current, body, change.at, 'person');
    current = result.snapshot;
    history.push(...result.history);
  }
  return { snapshot: current, history };
}

/** The history kept under the person's settings: newest first, within their days and count. */
export function pruneHistory(entries: readonly ContextHistoryEntry[], settings: ContextSettings, now: Date = new Date()): ContextHistoryEntry[] {
  if (!settings.history.on) return [];
  const { keepDays, maxEntries } = settings.history;
  const after = keepDays === null ? '' : new Date(now.getTime() - keepDays * 86_400_000).toISOString();
  const kept = entries.filter((e) => e.at >= after);
  return maxEntries === null ? kept : kept.slice(0, maxEntries);
}

// Reading from storage or the wire: anything malformed is left out, never trusted.

const str = (v: unknown): v is string => typeof v === 'string';
const optStr = (v: unknown): string | null => (typeof v === 'string' ? v : null);

function readEvidence(raw: unknown): ContextEvidence[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((e): e is ContextEvidence => {
    if (!e || typeof e !== 'object') return false;
    const { kind } = e as { kind?: unknown };
    if (kind === 'integration') return str((e as { integration?: unknown }).integration) && str((e as { ref?: unknown }).ref);
    return (kind === 'item' || kind === 'chat' || kind === 'session' || kind === 'feedback') && str((e as { id?: unknown }).id);
  });
}

export function readLine(raw: unknown): ContextLine | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!str(r.id) || !str(r.text) || !str(r.position) || !str(r.section) || !isLineSection(r.section) || !str(r.createdAt) || !str(r.updatedAt)) return null;
  const base = {
    id: r.id,
    section: r.section,
    text: r.text,
    position: r.position,
    projectId: optStr(r.projectId),
    goalId: optStr(r.goalId),
    themeId: optStr(r.themeId),
    expiresAt: optStr(r.expiresAt),
    evidence: readEvidence(r.evidence),
    version: typeof r.version === 'number' ? r.version : 1,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
  if (r.author === 'person') return { ...base, author: 'person', provenance: 'stated', replaces: optStr(r.replaces) };
  if (r.author !== 'ai') return null;
  const provenance = r.provenance === 'inferred' || r.provenance === 'agent' ? r.provenance : 'stated';
  const writtenBy = r.writtenBy === 'task' || r.writtenBy === 'mcp' ? r.writtenBy : 'chat';
  return {
    ...base,
    author: 'ai',
    provenance,
    ...(typeof r.confidence === 'number' ? { confidence: r.confidence } : {}),
    writtenBy,
    ...(str(r.promptVersion) ? { promptVersion: r.promptVersion } : {}),
    ...(str(r.aiRunId) ? { aiRunId: r.aiRunId } : {}),
  };
}

export function readSettings(raw: unknown): ContextSettings {
  const d = DEFAULT_CONTEXT_SETTINGS;
  if (!raw || typeof raw !== 'object') return d;
  const h = (raw as { history?: Record<string, unknown> }).history ?? {};
  const b = (raw as { backups?: Record<string, unknown> }).backups ?? {};
  const days = (v: unknown, fallback: number | null) => (v === null ? null : typeof v === 'number' && v >= 0 ? Math.round(v) : fallback);
  return {
    history: {
      on: typeof h.on === 'boolean' ? h.on : d.history.on,
      keepDays: days(h.keepDays, d.history.keepDays),
      maxEntries: days(h.maxEntries, d.history.maxEntries),
    },
    backups: { keepDays: days(b.keepDays, d.backups.keepDays) ?? 0 },
  };
}

function readSuggestion(raw: unknown): ContextSuggestion | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!str(r.id) || !str(r.lineId) || (r.op !== 'update' && r.op !== 'remove') || !str(r.at)) return null;
  const by = r.by === 'task' || r.by === 'mcp' ? r.by : 'chat';
  return { id: r.id, lineId: r.lineId, op: r.op, ...(str(r.text) ? { text: r.text } : {}), evidence: readEvidence(r.evidence), by, at: r.at };
}

/** A context snapshot from storage or the wire. */
export function toContextSnapshot(raw: unknown): ContextSnapshot {
  if (!raw || typeof raw !== 'object') throw new ContextChangeError('That isn’t a context.');
  const r = raw as Record<string, unknown>;
  const input = (r.userInput ?? {}) as Record<string, unknown>;
  const lines = Array.isArray(r.lines) ? r.lines.map(readLine).filter((l): l is ContextLine => l !== null) : [];
  const neverMention = Array.isArray(r.neverMention)
    ? r.neverMention.filter((n): n is NeverMentionEntry => !!n && typeof n === 'object' && str((n as NeverMentionEntry).id) && str((n as NeverMentionEntry).text) && str((n as NeverMentionEntry).createdAt))
    : [];
  return {
    lines,
    userInput: { markdown: str(input.markdown) ? input.markdown : '', version: typeof input.version === 'number' ? input.version : 0, updatedAt: optStr(input.updatedAt) },
    neverMention,
    suggestions: Array.isArray(r.suggestions) ? r.suggestions.map(readSuggestion).filter((s): s is ContextSuggestion => s !== null) : [],
    settings: readSettings(r.settings),
    seenAt: optStr(r.seenAt),
  };
}
