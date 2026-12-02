import type { SidebarChatFlag } from '../components/sidebar/types';

/*
 * The person's projects and chats, as the app keeps them: the records the
 * sidebar, the project picker and (later) the Projects and History pages
 * are drawn from, and the changes the person can make to them.
 *
 * Draft: projects and sessions are on the list of contract changes in
 * docs/11-app-mvp.md and are not in docs/03-data-contract.md yet. These
 * shapes are the app's side until they are, as the chat protocol is
 * (chat/protocol.ts); they should follow the contract once it's written.
 *
 * Everything here is the person's own (core data, in the docs' terms): it is
 * changed only by what they do, never rebuilt. Times are ISO 8601 strings,
 * so a snapshot is plain JSON, the same in local storage and on the wire.
 */

export type ProjectRecord = {
  id: string;
  name: string;
  /** A line under its name, in the person's words ("I hope to push the boundary of my knowledge…"); '' for none. */
  description: string;
  /**
   * What every chat started in it is told first, as the person wrote it (a
   * template may start it); '' for none.
   */
  instructions: string;
  /** The project it sits in, for a sub-project; null at the top. */
  parentId: string | null;
  /** Shown under "Pinned" in the sidebar (unless it's archived). */
  pinned: boolean;
  /**
   * When it was archived, or null. An archived project is listed only under
   * the Projects page's "Archived" tab, and not in the sidebar or the
   * project picker; nothing in it is deleted, and its rules keep running.
   */
  archivedAt: string | null;
  /**
   * Whether its chats may use the person's account memory, and add to it
   * (memory shared with chats outside projects). On unless they turn it off.
   */
  useAccountMemory: boolean;
  createdAt: string;
  updatedAt: string;
};

/** A chat, or a scroll session (a self-feed search) started in a project (A-005). */
export type SessionKind = 'chat' | 'scroll';

export type ChatRecord = {
  id: string;
  title: string;
  /** Absent for a chat. A scroll session's title is what was searched for; what was watched is kept in the history (history/types.ts), under the same id. */
  kind?: 'scroll';
  /** The project it's filed under, or null. */
  projectId: string | null;
  createdAt: string;
  /** When it last changed (a new message, a rename): recent chats are sorted by it. */
  updatedAt: string;
  /**
   * What hangs off it (a rule or scheduled task, a board), for the icons on
   * its row. Worked out by whoever keeps the rules and boards; the changes
   * below never set it. A scroll session's feed icon comes from `kind`, not from here.
   */
  flags?: Exclude<SidebarChatFlag, 'scroll'>[];
};

/**
 * Something in a project's context, which every chat in it can read: a file
 * the person uploaded, text they pasted, or a folder of either.
 */
export type ContextItemKind = 'file' | 'text' | 'folder';

export type ContextItem = {
  id: string;
  projectId: string;
  /** The folder it's in, or null at the top. */
  parentId: string | null;
  kind: ContextItemKind;
  /** A file's name with its extension ("build plan.md"); a text's title; a folder's name. */
  name: string;
  /** In bytes; 0 for a folder (its size is what's in it). */
  size: number;
  /** A file's media type, as the browser gave it ('' if none). */
  mime?: string;
  /**
   * The text, where it's kept: pasted text, and text files the device read.
   * Other files are kept by the store (the backend reads them); on this
   * device only their name and size are.
   */
  text?: string;
  createdAt: string;
};

/**
 * What a project's chats have learned and kept, by topic. Written by the
 * agent as the person works in the project, never by a change here; the
 * person can read it, and (later) correct or remove it.
 */
export type MemoryNote = {
  id: string;
  projectId: string;
  title: string;
  /** A line about it, for the list. */
  summary: string;
  /** All of it. */
  body: string;
  updatedAt: string;
};

/** Everything at once, as loaded. */
export type WorkspaceSnapshot = {
  projects: ProjectRecord[];
  chats: ChatRecord[];
  /** Every project's context. */
  context: ContextItem[];
  /** Every project's memory (from the store; see MemoryNote). */
  memory: MemoryNote[];
};

/** What the person can do to their projects and chats. */
export type WorkspaceChangeBody =
  | { type: 'project.create'; project: { id: string; name: string; description?: string; instructions?: string; parentId?: string | null; pinned?: boolean } }
  | { type: 'project.rename'; id: string; name: string }
  /** Its description; '' takes it away. */
  | { type: 'project.describe'; id: string; description: string }
  | { type: 'project.pin'; id: string; pinned: boolean }
  /**
   * Puts projects in the person's order (dragged in the sidebar): the ones
   * named take the places they held among themselves, in the order given;
   * the rest stay where they are. Projects are kept, and listed, in this order.
   */
  | { type: 'project.reorder'; ids: string[] }
  /** Archives it, or brings it back (false). */
  | { type: 'project.archive'; id: string; archived: boolean }
  /** Its instructions; '' takes them away. */
  | { type: 'project.instruct'; id: string; instructions: string }
  /** Whether its chats use the account's memory. */
  | { type: 'project.accountMemory'; id: string; on: boolean }
  /** Adds to a project's context: files, pasted text, folders (a folder before what's in it). Ids are made by the app. */
  | { type: 'context.add'; projectId: string; items: Omit<ContextItem, 'projectId' | 'createdAt'>[] }
  /** Takes things out of a project's context; a folder goes with everything in it. */
  | { type: 'context.remove'; projectId: string; ids: string[] }
  /** Moves it into another project (a sub-project), or to the top (null). */
  | { type: 'project.move'; id: string; parentId: string | null }
  /**
   * Its sub-projects move up a level. Its chats move up too ('keep'), or go
   * with it ('delete'). Its context and memory go with it.
   */
  | { type: 'project.delete'; id: string; chats: 'keep' | 'delete' }
  | { type: 'chat.create'; chat: { id: string; title: string; projectId?: string | null; kind?: SessionKind } }
  | { type: 'chat.rename'; id: string; title: string }
  /** Files it under a project, or takes it out of one (null). */
  | { type: 'chat.move'; id: string; projectId: string | null }
  | { type: 'chat.delete'; id: string };

/**
 * One change, as sent to a store. Ids are made by the app (new records'
 * too), so a change can be shown before any store has it, and sent again
 * after a dropped connection without being made twice (`changeId`).
 */
export type WorkspaceChange = WorkspaceChangeBody & {
  changeId: string;
  /** When it was made: the changed records' updatedAt. */
  at: string;
};

/**
 * Where projects and chats are kept: this device (stores.ts,
 * createLocalWorkspaceStore; the desktop app's database later), or the
 * backend (createHttpWorkspaceStore). useWorkspace works with either.
 */
export type WorkspaceStore = {
  load: () => Promise<WorkspaceSnapshot>;
  /**
   * Makes one change. Resolves once it's kept, with the snapshot after it
   * if the store has it at hand; rejects (with a reason to show) if it
   * can't be made. Changes are sent one at a time, in order.
   */
  apply: (change: WorkspaceChange) => Promise<WorkspaceSnapshot | void>;
  /** Changes made elsewhere (another tab or window, another device), if the store hears of them. */
  subscribe?: (onChange: (snapshot: WorkspaceSnapshot) => void) => () => void;
};
