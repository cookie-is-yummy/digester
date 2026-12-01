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
   * below never set it.
   */
  flags?: SidebarChatFlag[];
};

/** Everything at once, as loaded. */
export type WorkspaceSnapshot = {
  projects: ProjectRecord[];
  chats: ChatRecord[];
};

/** What the person can do to their projects and chats. */
export type WorkspaceChangeBody =
  | { type: 'project.create'; project: { id: string; name: string; description?: string; instructions?: string; parentId?: string | null; pinned?: boolean } }
  | { type: 'project.rename'; id: string; name: string }
  /** Its description; '' takes it away. */
  | { type: 'project.describe'; id: string; description: string }
  | { type: 'project.pin'; id: string; pinned: boolean }
  /** Archives it, or brings it back (false). */
  | { type: 'project.archive'; id: string; archived: boolean }
  /** Moves it into another project (a sub-project), or to the top (null). */
  | { type: 'project.move'; id: string; parentId: string | null }
  /**
   * Its sub-projects move up a level. Its chats move up too ('keep'), or go
   * with it ('delete').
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
