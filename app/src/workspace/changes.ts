import type { ChatRecord, ContextItem, MemoryNote, ProjectRecord, WorkspaceChange, WorkspaceSnapshot } from './types';

/*
 * What each change does, in one place: the local store keeps its data with
 * it, and useWorkspace shows changes with it before the store confirms
 * them. A backend should do the same (and can be tested against it).
 */

/** The longest name or title kept. */
export const MAX_NAME_LENGTH = 200;
/** The longest description kept. */
export const MAX_DESCRIPTION_LENGTH = 500;
/** The longest instructions kept. */
export const MAX_INSTRUCTIONS_LENGTH = 20_000;

/** A change that can't be made, with the reason to show. */
export class WorkspaceChangeError extends Error {
  override name = 'WorkspaceChangeError';
}

export const EMPTY_WORKSPACE: WorkspaceSnapshot = { projects: [], chats: [], context: [], memory: [] };

/** The most text kept for one context item (about 200 kB). */
export const MAX_CONTEXT_TEXT = 200_000;

/** A new id for a project, a chat or a change. */
export function newId(prefix: string): string {
  const random = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${random}`;
}

function cleanName(value: string, what: string): string {
  const name = value.replace(/\s+/g, ' ').trim();
  if (!name) throw new WorkspaceChangeError(`A ${what} needs a name.`);
  return name.slice(0, MAX_NAME_LENGTH);
}

/** A description: one line, trimmed; may be empty. */
const cleanDescription = (value: string | undefined) => (value ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_DESCRIPTION_LENGTH);
/** Instructions keep their lines. */
const cleanInstructions = (value: string | undefined) => (value ?? '').trim().slice(0, MAX_INSTRUCTIONS_LENGTH);

function project(snapshot: WorkspaceSnapshot, id: string): ProjectRecord {
  const found = snapshot.projects.find((p) => p.id === id);
  if (!found) throw new WorkspaceChangeError('That project is no longer there.');
  return found;
}

function chat(snapshot: WorkspaceSnapshot, id: string): ChatRecord {
  const found = snapshot.chats.find((c) => c.id === id);
  if (!found) throw new WorkspaceChangeError('That chat is no longer there.');
  return found;
}

/** A project to put something in: null, or one that exists. */
function parent(snapshot: WorkspaceSnapshot, id: string | null | undefined): string | null {
  return id ? project(snapshot, id).id : null;
}

/** Whether `id` is `ancestor` or sits somewhere inside it. */
function isWithin(snapshot: WorkspaceSnapshot, id: string | null, ancestor: string): boolean {
  for (let at = id, hops = 0; at && hops <= snapshot.projects.length; hops++) {
    if (at === ancestor) return true;
    at = snapshot.projects.find((p) => p.id === at)?.parentId ?? null;
  }
  return false;
}

const updateProject = (snapshot: WorkspaceSnapshot, id: string, fields: Partial<ProjectRecord>): WorkspaceSnapshot => ({
  ...snapshot,
  projects: snapshot.projects.map((p) => (p.id === id ? { ...p, ...fields } : p)),
});

const updateChat = (snapshot: WorkspaceSnapshot, id: string, fields: Partial<ChatRecord>): WorkspaceSnapshot => ({
  ...snapshot,
  chats: snapshot.chats.map((c) => (c.id === id ? { ...c, ...fields } : c)),
});

/**
 * The snapshot after a change; the one given is left as it was. Throws a
 * WorkspaceChangeError if the change can't be made (an empty name, a
 * record that's gone, a project put inside itself, an id already taken).
 */
export function applyChange(snapshot: WorkspaceSnapshot, change: WorkspaceChange): WorkspaceSnapshot {
  const { at } = change;
  switch (change.type) {
    case 'project.create': {
      const { id } = change.project;
      if (snapshot.projects.some((p) => p.id === id)) throw new WorkspaceChangeError('That project already exists.');
      const record: ProjectRecord = {
        id,
        name: cleanName(change.project.name, 'project'),
        description: cleanDescription(change.project.description),
        instructions: cleanInstructions(change.project.instructions),
        parentId: parent(snapshot, change.project.parentId),
        pinned: change.project.pinned ?? false,
        archivedAt: null,
        useAccountMemory: true,
        createdAt: at,
        updatedAt: at,
      };
      return { ...snapshot, projects: [...snapshot.projects, record] };
    }
    case 'project.rename':
      project(snapshot, change.id);
      return updateProject(snapshot, change.id, { name: cleanName(change.name, 'project'), updatedAt: at });
    case 'project.describe':
      project(snapshot, change.id);
      return updateProject(snapshot, change.id, { description: cleanDescription(change.description), updatedAt: at });
    case 'project.pin': {
      const p = project(snapshot, change.id);
      const next = updateProject(snapshot, change.id, { pinned: change.pinned, updatedAt: at });
      if (!change.pinned || p.pinned) return next;
      // Newly pinned: last among the pinned, as it's added to the end of the sidebar's list.
      const moved = next.projects.find((x) => x.id === change.id)!;
      return { ...next, projects: [...next.projects.filter((x) => x.id !== change.id), moved] };
    }
    case 'project.reorder': {
      const ids = change.ids;
      if (new Set(ids).size !== ids.length) throw new WorkspaceChangeError('A project is named twice.');
      for (const id of ids) project(snapshot, id);
      const named = new Set(ids);
      let k = 0;
      // The places the named ones held, refilled in the new order; nothing else moves, and nothing is marked changed.
      return { ...snapshot, projects: snapshot.projects.map((p) => (named.has(p.id) ? project(snapshot, ids[k++]) : p)) };
    }
    case 'project.archive': {
      const p = project(snapshot, change.id);
      if (change.archived === (p.archivedAt !== null)) return snapshot;
      return updateProject(snapshot, change.id, { archivedAt: change.archived ? at : null, updatedAt: at });
    }
    case 'project.instruct':
      project(snapshot, change.id);
      return updateProject(snapshot, change.id, { instructions: cleanInstructions(change.instructions), updatedAt: at });
    case 'project.accountMemory':
      project(snapshot, change.id);
      return updateProject(snapshot, change.id, { useAccountMemory: change.on, updatedAt: at });
    case 'context.add': {
      project(snapshot, change.projectId);
      const ids = new Set(snapshot.context.map((c) => c.id));
      const folders = new Set(snapshot.context.filter((c) => c.projectId === change.projectId && c.kind === 'folder').map((c) => c.id));
      const added: ContextItem[] = [];
      for (const item of change.items) {
        if (ids.has(item.id)) throw new WorkspaceChangeError('That’s already in the context.');
        if (item.parentId && !folders.has(item.parentId)) throw new WorkspaceChangeError('That folder is no longer there.');
        const name = cleanName(item.name, item.kind === 'folder' ? 'folder' : item.kind === 'text' ? 'text' : 'file');
        added.push({
          id: item.id,
          projectId: change.projectId,
          parentId: item.parentId,
          kind: item.kind,
          name,
          size: item.kind === 'folder' ? 0 : Math.max(0, Math.round(item.size)),
          ...(item.mime ? { mime: item.mime } : {}),
          ...(item.text !== undefined && item.kind !== 'folder' ? { text: item.text.slice(0, MAX_CONTEXT_TEXT) } : {}),
          createdAt: at,
        });
        ids.add(item.id);
        if (item.kind === 'folder') folders.add(item.id);
      }
      return { ...updateProject(snapshot, change.projectId, { updatedAt: at }), context: [...snapshot.context, ...added] };
    }
    case 'context.remove': {
      project(snapshot, change.projectId);
      // A folder goes with everything in it.
      const gone = new Set(change.ids);
      for (let grew = true; grew; ) {
        grew = false;
        for (const c of snapshot.context) {
          if (!gone.has(c.id) && c.parentId && gone.has(c.parentId)) {
            gone.add(c.id);
            grew = true;
          }
        }
      }
      return {
        ...updateProject(snapshot, change.projectId, { updatedAt: at }),
        context: snapshot.context.filter((c) => !(c.projectId === change.projectId && gone.has(c.id))),
      };
    }
    case 'project.move': {
      project(snapshot, change.id);
      const parentId = parent(snapshot, change.parentId);
      if (isWithin(snapshot, parentId, change.id)) throw new WorkspaceChangeError('A project can’t go inside itself.');
      return updateProject(snapshot, change.id, { parentId, updatedAt: at });
    }
    case 'project.delete': {
      const gone = project(snapshot, change.id);
      const up = gone.parentId;
      return {
        context: snapshot.context.filter((c) => c.projectId !== gone.id),
        memory: snapshot.memory.filter((m) => m.projectId !== gone.id),
        projects: snapshot.projects.filter((p) => p.id !== gone.id).map((p) => (p.parentId === gone.id ? { ...p, parentId: up, updatedAt: at } : p)),
        chats:
          change.chats === 'delete'
            ? snapshot.chats.filter((c) => c.projectId !== gone.id)
            : snapshot.chats.map((c) => (c.projectId === gone.id ? { ...c, projectId: up, updatedAt: at } : c)),
      };
    }
    case 'chat.create': {
      const { id } = change.chat;
      if (snapshot.chats.some((c) => c.id === id)) throw new WorkspaceChangeError('That chat already exists.');
      const record: ChatRecord = {
        id,
        title: cleanName(change.chat.title, change.chat.kind === 'scroll' ? 'scroll session' : 'chat'),
        projectId: parent(snapshot, change.chat.projectId),
        createdAt: at,
        updatedAt: at,
        ...(change.chat.kind === 'scroll' ? { kind: 'scroll' as const } : {}),
      };
      return { ...snapshot, chats: [...snapshot.chats, record] };
    }
    case 'chat.rename':
      chat(snapshot, change.id);
      return updateChat(snapshot, change.id, { title: cleanName(change.title, 'chat'), updatedAt: at });
    case 'chat.move':
      chat(snapshot, change.id);
      return updateChat(snapshot, change.id, { projectId: parent(snapshot, change.projectId), updatedAt: at });
    case 'chat.delete':
      chat(snapshot, change.id);
      return { ...snapshot, chats: snapshot.chats.filter((c) => c.id !== change.id) };
  }
}

/*
 * Reading a snapshot that came from outside (storage, the backend): rows
 * that aren't whole are left out rather than trusted.
 */

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const str = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const FLAGS = new Set(['rule', 'board']);

function toProject(row: unknown): ProjectRecord | null {
  if (!isRecord(row) || !str(row.id) || !str(row.name) || !str(row.createdAt) || !str(row.updatedAt)) return null;
  return {
    id: row.id,
    name: row.name,
    description: typeof row.description === 'string' ? cleanDescription(row.description) : '',
    instructions: typeof row.instructions === 'string' ? cleanInstructions(row.instructions) : '',
    parentId: str(row.parentId) ? row.parentId : null,
    pinned: row.pinned === true,
    archivedAt: str(row.archivedAt) ? row.archivedAt : null,
    useAccountMemory: row.useAccountMemory !== false,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toChat(row: unknown): ChatRecord | null {
  if (!isRecord(row) || !str(row.id) || !str(row.title) || !str(row.createdAt) || !str(row.updatedAt)) return null;
  const record: ChatRecord = {
    id: row.id,
    title: row.title,
    projectId: str(row.projectId) ? row.projectId : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
  if (row.kind === 'scroll') record.kind = 'scroll';
  const flags = Array.isArray(row.flags) ? row.flags.filter((f): f is NonNullable<ChatRecord['flags']>[number] => typeof f === 'string' && FLAGS.has(f)) : [];
  if (flags.length) record.flags = flags;
  return record;
}

const KINDS = new Set(['file', 'text', 'folder']);

function toContextItem(row: unknown): ContextItem | null {
  if (!isRecord(row) || !str(row.id) || !str(row.projectId) || !str(row.name) || !str(row.createdAt) || typeof row.kind !== 'string' || !KINDS.has(row.kind)) return null;
  const item: ContextItem = {
    id: row.id,
    projectId: row.projectId,
    parentId: str(row.parentId) ? row.parentId : null,
    kind: row.kind as ContextItem['kind'],
    name: row.name,
    size: typeof row.size === 'number' && row.size >= 0 ? row.size : 0,
    createdAt: row.createdAt,
  };
  if (typeof row.mime === 'string' && row.mime) item.mime = row.mime;
  if (typeof row.text === 'string') item.text = row.text;
  return item;
}

function toMemoryNote(row: unknown): MemoryNote | null {
  if (!isRecord(row) || !str(row.id) || !str(row.projectId) || !str(row.title) || !str(row.updatedAt)) return null;
  return {
    id: row.id,
    projectId: row.projectId,
    title: row.title,
    summary: typeof row.summary === 'string' ? row.summary : '',
    body: typeof row.body === 'string' ? row.body : '',
    updatedAt: row.updatedAt,
  };
}

/** A snapshot from untrusted JSON: whole rows only, and no links to projects that aren't there. */
export function toSnapshot(value: unknown): WorkspaceSnapshot {
  const rows = (key: string): unknown[] => (isRecord(value) && Array.isArray(value[key]) ? value[key] : []);
  const projects = rows('projects').map(toProject).filter((p): p is ProjectRecord => p !== null);
  const ids = new Set(projects.map((p) => p.id));
  return {
    projects: projects.map((p) => (p.parentId && !ids.has(p.parentId) ? { ...p, parentId: null } : p)),
    chats: rows('chats')
      .map(toChat)
      .filter((c): c is ChatRecord => c !== null)
      .map((c) => (c.projectId && !ids.has(c.projectId) ? { ...c, projectId: null } : c)),
    context: rows('context')
      .map(toContextItem)
      .filter((c): c is ContextItem => c !== null && ids.has(c.projectId)),
    memory: rows('memory')
      .map(toMemoryNote)
      .filter((m): m is MemoryNote => m !== null && ids.has(m.projectId)),
  };
}
