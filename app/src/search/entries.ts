import { plainText } from '../context/render';
import { sectionDef } from '../context/sections';
import type { ContextSnapshot } from '../context/types';
import type { RuleRecord } from '../rules/types';
import type { WorkspaceSnapshot } from '../workspace/types';
import type { SearchEntry, SearchKind } from './types';
import { inTab } from './match';
import { lastActivity } from '../workspace/projects';

/*
 * The search's entries, from the records they come from. The components
 * and the matching never see records, only these.
 */

/** Chats and scroll sessions, with the project they're in; a chat's kept turns as its body, where loaded. */
export function sessionEntries(snapshot: WorkspaceSnapshot | null, texts: ReadonlyMap<string, string> = new Map()): SearchEntry[] {
  if (!snapshot) return [];
  const names = new Map(snapshot.projects.map((p) => [p.id, p.name]));
  return snapshot.chats.map((c) => ({
    id: c.id,
    kind: c.kind === 'scroll' ? 'scroll' : 'chat',
    title: c.title,
    ...(c.projectId && names.has(c.projectId) ? { context: names.get(c.projectId) } : {}),
    ...(texts.has(c.id) ? { body: texts.get(c.id) } : {}),
    updatedAt: c.updatedAt,
  }));
}

/**
 * Projects (archived ones too: they can still be opened), with their
 * descriptions and instructions as body. Dated by when they were last
 * worked on: their own last change, or their newest chat's.
 */
export function projectEntries(snapshot: WorkspaceSnapshot | null): SearchEntry[] {
  if (!snapshot) return [];
  return snapshot.projects.map((p) => ({
    id: p.id,
    kind: 'project',
    title: p.name,
    ...(p.archivedAt ? { context: 'Archived' } : {}),
    body: [p.description, p.instructions].filter(Boolean).join(' '),
    updatedAt: lastActivity(p, snapshot.chats),
  }));
}

/** Rules and scheduled tasks, with their prompts as body, and what needs the person as a note. */
export function ruleEntries(rules: readonly RuleRecord[], projectName: (id: string) => string | undefined): SearchEntry[] {
  return rules.map((r) => {
    const project = r.projectId ? projectName(r.projectId) : undefined;
    return {
      id: r.id,
      kind: 'rule',
      title: r.title,
      ...(project ? { context: project } : {}),
      body: r.text,
      updatedAt: r.lastRunAt && r.lastRunAt > r.updatedAt ? r.lastRunAt : r.updatedAt,
      ...(ruleNote(r) ? { note: ruleNote(r) } : {}),
    };
  });
}

/**
 * The personal context's lines, found by what they say (under All only,
 * and never among the suggestions before anything's typed), with their
 * section and, for a project's, the project.
 */
export function contextLineEntries(snapshot: ContextSnapshot | null, projectName: (id: string) => string | undefined): SearchEntry[] {
  if (!snapshot) return [];
  return snapshot.lines.map((l) => {
    const project = l.projectId ? projectName(l.projectId) : undefined;
    return {
      id: l.id,
      kind: 'context',
      title: plainText(l.text),
      context: project ? `${sectionDef(l.section).heading} · ${project}` : sectionDef(l.section).heading,
      tabs: [],
      updatedAt: l.updatedAt,
    };
  });
}

/** What a rule wants from the person, if anything: it's on hold, or has entries they haven't opened. */
export function ruleNote(r: RuleRecord): string | undefined {
  if (r.status === 'on_hold') return 'On hold';
  if (r.unseen > 0) return `${r.unseen} new`;
  return undefined;
}

/** A turn's words, as a chat's body: what was asked, and the answer's text (not its citations or cards). */
export function turnsText(turns: readonly { prompt: string; blocks: readonly unknown[] }[]): string {
  const parts: string[] = [];
  for (const t of turns) {
    parts.push(t.prompt);
    for (const b of t.blocks) {
      if (typeof b !== 'object' || b === null) continue;
      const inlines = (b as { inlines?: unknown }).inlines;
      if (!Array.isArray(inlines)) continue;
      for (const i of inlines) if (i && typeof i === 'object' && typeof (i as { text?: unknown }).text === 'string') parts.push((i as { text: string }).text);
    }
  }
  return parts.join(' ');
}

/** A group of suggestions, shown before anything's typed. */
export type SearchSuggestionGroup = { id: string; title: string; entries: SearchEntry[] };

/**
 * What the search shows before anything's typed, as in the design:
 *
 * - "Needs attention": rules on hold, or with entries not yet opened.
 * - "Active": what's open or being answered now (`active`, in order).
 * - "Recents": the newest of the rest.
 * - "Actions": things to start (always there, under every tab that has one).
 *
 * Each under the tab, and each entry only once.
 */
export function suggestions(
  entries: readonly SearchEntry[],
  { tab = 'all', active = [], actions = [], recents = 5, attention = 3 }: {
    tab?: SearchKind | 'all';
    /** Entries open or running now, with what to say beside them ("Answering"). */
    active?: readonly { kind: SearchKind; id: string; note?: string }[];
    actions?: readonly SearchEntry[];
    recents?: number;
    attention?: number;
  } = {},
): SearchSuggestionGroup[] {
  const shown = new Set<string>();
  const key = (e: { kind: SearchKind; id: string }) => `${e.kind}:${e.id}`;
  const take = (list: SearchEntry[]) => {
    for (const e of list) shown.add(key(e));
    return list;
  };
  const listed = entries.filter((e) => inTab(e, tab) && e.kind !== 'page' && e.kind !== 'action' && e.kind !== 'context');
  const newest = [...listed].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));

  const needs = take(newest.filter((e) => e.kind === 'rule' && e.note).slice(0, attention));
  const byKey = new Map(listed.map((e) => [key(e), e]));
  const now = take(
    active.flatMap((a) => {
      const e = byKey.get(key(a));
      return e && !shown.has(key(e)) ? [a.note ? { ...e, note: a.note } : e] : [];
    }),
  );
  const recent = take(newest.filter((e) => !shown.has(key(e))).slice(0, recents));
  const starts = actions.filter((a) => inTab(a, tab));

  return [
    { id: 'attention', title: 'Needs attention', entries: needs },
    { id: 'active', title: 'Active', entries: now },
    { id: 'recents', title: 'Recents', entries: recent },
    { id: 'actions', title: 'Actions', entries: starts },
  ].filter((g) => g.entries.length > 0);
}
