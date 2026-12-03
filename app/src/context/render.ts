import { byPosition } from './positions';
import { CONTEXT_SECTIONS } from './sections';
import type { ContextLine, ContextSnapshot, LineSectionKey } from './types';

/*
 * The context as agents read it (A-009 › Rendering), and which lines show
 * where: on the context page (all, general, or one project's), in a
 * project's Memory tab, and in a chat (by its project and its project's
 * account-memory switch).
 */

/** Which lines a view or a chat sees. */
export type ContextScope =
  /** Every line (the context page's "All"). */
  | { kind: 'all' }
  /** Lines about no project. */
  | { kind: 'general' }
  /** One project's lines (its Memory tab; the context page's filter). */
  | { kind: 'project'; id: string };

export const inScope = (l: ContextLine, scope: ContextScope) =>
  scope.kind === 'all' ? true : scope.kind === 'general' ? l.projectId === null : l.projectId === scope.id;

/** A Right now line past its time. */
/**
 * The last day of a line kept until a date, as "Dec 10": such a line ends at
 * the midnight (UTC) after it. A line kept for a while (a week, by the
 * backend) ends at any other moment, and has none (A-013 F18).
 */
export function lastDay(l: Pick<ContextLine, 'expiresAt'>): string | null {
  if (!l.expiresAt || !/T00:00:00(\.000)?Z$/.test(l.expiresAt)) return null;
  const end = new Date(Date.parse(l.expiresAt) - 86_400_000);
  return Number.isNaN(end.getTime()) ? null : end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export const isExpired = (l: ContextLine, now: Date = new Date()) => !!l.expiresAt && l.expiresAt <= now.toISOString();

/** A section's lines in a scope, in order. */
export function sectionLines(snapshot: ContextSnapshot | null, section: LineSectionKey, scope: ContextScope): ContextLine[] {
  return (snapshot?.lines ?? []).filter((l) => l.section === section && inScope(l, scope)).sort(byPosition);
}

/** What the AI changed since the person last looked: lines it added or changed, and its suggestions. */
export function updatesSince(snapshot: ContextSnapshot | null): number {
  if (!snapshot) return 0;
  const since = snapshot.seenAt ?? '';
  return snapshot.lines.filter((l) => l.author === 'ai' && l.updatedAt > since).length + snapshot.suggestions.filter((s) => s.at > since).length;
}

/** Whether an AI line is new or changed since the person last looked. */
export const isUpdate = (l: ContextLine, seenAt: string | null) => l.author === 'ai' && l.updatedAt > (seenAt ?? '');

/** A line's inline Markdown as plain words: link text kept, marks dropped (search, the never-mention box). */
export const plainText = (markdown: string) =>
  markdown
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Heading levels moved down, so the person's Markdown can't break the document's own (`#` → `###`). */
export function demoteHeadings(markdown: string, by = 2): string {
  let fenced = false;
  return markdown
    .split('\n')
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
      if (fenced) return line;
      return line.replace(/^(#{1,6})(\s)/, (_, hashes: string, space: string) => `${'#'.repeat(Math.min(6, hashes.length + by))}${space}`);
    })
    .join('\n');
}

/**
 * The context as a chat (or the person's own AI) reads it: every heading in
 * the fixed order, even when empty, each line one bullet with its id, the
 * person's and the AI's together. Outside a project: the general lines and
 * User input. In one: those too (unless its account-memory switch is off),
 * plus its own lines and its parent's, marked "(this project)".
 */
export function renderContext(
  snapshot: ContextSnapshot,
  {
    projectIds = [],
    accountMemory = true,
    now = new Date(),
  }: {
    /** The chat's project, then its parent: their lines are read too. */
    projectIds?: readonly string[];
    /** The project's switch: off, and only the project's own lines are read. */
    accountMemory?: boolean;
    now?: Date;
  } = {},
): string {
  const general = projectIds.length === 0 || accountMemory;
  const out: string[] = ['# Personal context', ''];
  for (const s of CONTEXT_SECTIONS) {
    out.push(`## ${s.heading}`, '');
    if (s.key === 'user_input') {
      const md = general ? snapshot.userInput.markdown.trim() : '';
      out.push(md ? demoteHeadings(md) : '_Nothing yet._', '');
      continue;
    }
    const lines = snapshot.lines
      .filter((l) => l.section === s.key && !isExpired(l, now) && ((general && l.projectId === null) || (l.projectId !== null && projectIds.includes(l.projectId))))
      .sort(byPosition);
    if (lines.length === 0) out.push('_Nothing yet._');
    for (const l of lines) {
      const marks = [l.author === 'ai' && l.provenance === 'inferred' ? '(inferred)' : '', l.projectId !== null ? '(this project)' : ''].filter(Boolean).join(' ');
      out.push(`- ${l.text}${marks ? ` ${marks}` : ''} <!-- ${l.id} -->`);
    }
    out.push('');
  }
  return `${out.join('\n').trimEnd()}\n`;
}
