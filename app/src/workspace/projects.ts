import type { ChatRecord, ProjectRecord, WorkspaceSnapshot } from './types';

/*
 * The Projects page and a project's own page, from the person's projects
 * and chats: which projects show and in what order (search and sort), when
 * each was last worked on, and the chats and scroll sessions in one.
 */

export type ProjectsSort = 'updated' | 'created' | 'name';

export type ProjectsQuery = {
  /** Words the name or description must contain. */
  search: string;
  sort: ProjectsSort;
  /** The "Archived" tab: archived projects only. Otherwise, only those that aren't. */
  archived: boolean;
};

export const DEFAULT_PROJECTS_QUERY: ProjectsQuery = { search: '', sort: 'updated', archived: false };

const words = (search: string) => search.toLowerCase().split(/\s+/).filter(Boolean);
const matches = (text: string, terms: readonly string[]) => {
  const haystack = text.toLowerCase();
  return terms.every((t) => haystack.includes(t));
};

/** The chats and scroll sessions filed under a project, newest first. */
export function sessionsIn(snapshot: WorkspaceSnapshot | null, projectId: string): ChatRecord[] {
  return (snapshot?.chats ?? []).filter((c) => c.projectId === projectId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** When a project was last worked on: its own last change, or its newest chat's, whichever is later (ISO). */
export function lastActivity(project: ProjectRecord, chats: readonly ChatRecord[]): string {
  return chats.reduce((latest, c) => (c.projectId === project.id && c.updatedAt > latest ? c.updatedAt : latest), project.updatedAt);
}

/**
 * The projects to list, archived or not: pinned ones first, then the rest, each part in the
 * chosen order (most recently worked on, newest made, or by name). A
 * search keeps those whose name or description has every word.
 */
export function queryProjects(snapshot: WorkspaceSnapshot | null, { search, sort, archived }: ProjectsQuery): ProjectRecord[] {
  if (!snapshot) return [];
  const terms = words(search);
  const activity = new Map(snapshot.projects.map((p) => [p.id, lastActivity(p, snapshot.chats)]));
  const order = (a: ProjectRecord, b: ProjectRecord) =>
    sort === 'name' ? a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    : sort === 'created' ? b.createdAt.localeCompare(a.createdAt)
    : (activity.get(b.id) ?? '').localeCompare(activity.get(a.id) ?? '');
  return snapshot.projects
    .filter((p) => (p.archivedAt !== null) === archived)
    .filter((p) => !terms.length || matches(`${p.name} ${p.description}`, terms))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || order(a, b));
}

/** A project's sessions whose titles have every word of the search. */
export function searchSessions(sessions: readonly ChatRecord[], search: string): ChatRecord[] {
  const terms = words(search);
  return terms.length ? sessions.filter((s) => matches(s.title, terms)) : [...sessions];
}

/**
 * When something was last worked on, as the Projects page says it: "just
 * now", "12 minutes ago", "3 hours ago", "yesterday", "5 days ago", then
 * the date ("Nov 24"; "Nov 24, 2025" in another year).
 */
export function relativeDay(date: Date, now: Date = new Date()): string {
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((midnight(now) - midnight(date)) / 86_400_000);
  if (days <= 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
}

/** A short title for a chat or scroll session from the prompt that started it. */
export function titleFrom(prompt: string, max = 60): string {
  const line = prompt.replace(/\s+/g, ' ').trim();
  if (line.length <= max) return line;
  const cut = line.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:–—-]+$/, '')}…`;
}
