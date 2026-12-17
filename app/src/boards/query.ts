import type { ChatRecord, WorkspaceSnapshot } from '../workspace/types';
import type { BoardDoc } from './types';

/*
 * What the Boards page lists: every board in the workspace, filtered (all,
 * those in no project, or one project's) and sorted. A board was last
 * edited when its contents last changed, or its name, whichever is later.
 */

export type BoardsQuery = {
  search: string;
  /** 'all', 'none' (in no project), or a project's id. */
  project: string;
  sort: 'edited' | 'created' | 'name';
};

export const DEFAULT_BOARDS_QUERY: BoardsQuery = { search: '', project: 'all', sort: 'edited' };

export type BoardListing = { board: ChatRecord; doc: BoardDoc | undefined; editedAt: string };

export function boardsOf(snapshot: WorkspaceSnapshot | null): ChatRecord[] {
  return (snapshot?.chats ?? []).filter((c) => c.kind === 'board');
}

export function lastEdited(board: ChatRecord, doc: BoardDoc | undefined): string {
  return doc && doc.updatedAt > board.updatedAt ? doc.updatedAt : board.updatedAt;
}

export function queryBoards(snapshot: WorkspaceSnapshot | null, docs: ReadonlyMap<string, BoardDoc>, q: BoardsQuery): BoardListing[] {
  const words = q.search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const list = boardsOf(snapshot)
    .filter((b) => (q.project === 'all' ? true : q.project === 'none' ? b.projectId === null : b.projectId === q.project))
    .map((board) => ({ board, doc: docs.get(board.id), editedAt: lastEdited(board, docs.get(board.id)) }))
    .filter(({ board, doc }) => {
      if (!words.length) return true;
      const text = [board.title, ...(doc?.elements ?? []).map(textOf)].join(' ').toLowerCase();
      return words.every((w) => text.includes(w));
    });
  const by = {
    edited: (a: BoardListing, b: BoardListing) => b.editedAt.localeCompare(a.editedAt),
    created: (a: BoardListing, b: BoardListing) => b.board.createdAt.localeCompare(a.board.createdAt),
    name: (a: BoardListing, b: BoardListing) => a.board.title.localeCompare(b.board.title, undefined, { sensitivity: 'base' }),
  }[q.sort];
  return list.sort(by);
}

/** The words on an element, for the search: its text, its title, its label. */
export function textOf(e: BoardDoc['elements'][number]): string {
  const parts = [e.label ?? ''];
  if (e.kind === 'text') parts.push(e.text);
  if (e.kind === 'shape' && e.text) parts.push(e.text);
  if (e.kind === 'media') parts.push(e.media.title, e.media.excerpt ?? '');
  if (e.kind === 'frame' || e.kind === 'collection') parts.push(e.name);
  return parts.join(' ');
}
