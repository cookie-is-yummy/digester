import type { ProjectGroup } from '../components/ask/pickers';
import type { SidebarChatData, SidebarChatFlag, SidebarProjectData } from '../components/sidebar/types';
import type { ChatRecord, ProjectRecord, WorkspaceSnapshot } from './types';

/*
 * The sidebar's and the project picker's data, from the person's projects
 * and chats. The components only ever see their own plain data
 * (components/sidebar/types.ts); this is where the records become it.
 */

/** How many chats a list in the sidebar shows (a project's, Recents); "View all" only when there are more. */
export const SIDEBAR_LIST_LIMIT = 10;

const newestFirst = (a: { updatedAt: string }, b: { updatedAt: string }) => b.updatedAt.localeCompare(a.updatedAt);
/** Top-level projects before sub-projects; otherwise in the order they were made (the store's order). */
const topFirst = (a: ProjectRecord, b: ProjectRecord) => Number(a.parentId !== null) - Number(b.parentId !== null);

function toChatData(chat: ChatRecord): SidebarChatData {
  // A scroll session wears the feed icon, a board the board icon, before any other flags.
  const own: SidebarChatFlag[] = chat.kind === 'scroll' ? ['scroll'] : chat.kind === 'board' ? ['board'] : [];
  const flags: SidebarChatFlag[] = [...own, ...(chat.flags ?? []).filter((f) => !own.includes(f))];
  return { id: chat.id, title: chat.title, updatedAt: new Date(chat.updatedAt), ...(flags.length ? { flags } : {}) };
}

export type SidebarDataOptions = {
  /** Which chats Recents lists: every chat, only those not in a project, or those not under a pinned project (which the sidebar shows anyway). Default 'all'. */
  recents?: 'all' | 'unfiled' | 'unpinned';
  /** How many chats Recents lists. Default SIDEBAR_LIST_LIMIT. */
  recentLimit?: number;
  /** Projects whose chats start hidden in the sidebar. */
  collapsed?: ReadonlySet<string>;
};

export type SidebarData = {
  /** Pinned projects that aren't archived, in the person's order (dragged in the sidebar), each with its chats, newest first. */
  pinned: SidebarProjectData[];
  recents: SidebarChatData[];
  /** Whether Recents has more chats than it lists (so "View all" shows). */
  recentsMore: boolean;
  /** For the project picker under the prompt box: pinned, then the rest (not archived ones). */
  projectGroups: ProjectGroup[];
};

export function sidebarData(snapshot: WorkspaceSnapshot | null, { recents = 'all', recentLimit = SIDEBAR_LIST_LIMIT, collapsed }: SidebarDataOptions = {}): SidebarData {
  if (!snapshot) return { pinned: [], recents: [], recentsMore: false, projectGroups: [] };
  const chatsIn = (projectId: string) => snapshot.chats.filter((c) => c.projectId === projectId).sort(newestFirst);
  // Archived projects are only on the Projects page's "Archived" tab; their chats show in Recents, as an unpinned project's do.
  const open = snapshot.projects.filter((p) => p.archivedAt === null);
  // The person's order: they drag pinned projects into it (project.reorder).
  const pinnedProjects = open.filter((p) => p.pinned);
  const pinnedIds = new Set(pinnedProjects.map((p) => p.id));
  const others = open.filter((p) => !p.pinned).sort(topFirst);
  const recentChats = snapshot.chats
    .filter((c) => recents === 'all' || c.projectId === null || (recents === 'unpinned' && !pinnedIds.has(c.projectId)))
    .sort(newestFirst);
  return {
    pinned: pinnedProjects.map((p) => {
      const chats = chatsIn(p.id);
      return {
        id: p.id,
        name: p.name,
        chats: chats.slice(0, SIDEBAR_LIST_LIMIT).map(toChatData),
        ...(chats.length > SIDEBAR_LIST_LIMIT ? { more: true } : {}),
        ...(collapsed?.has(p.id) ? { expanded: false } : {}),
      };
    }),
    recents: recentChats.slice(0, recentLimit).map(toChatData),
    recentsMore: recentChats.length > recentLimit,
    projectGroups: [
      { title: 'Pinned', projects: pinnedProjects.map(({ id, name }) => ({ id, name })) },
      ...(others.length ? [{ title: 'Projects', projects: others.map(({ id, name }) => ({ id, name })) }] : []),
    ],
  };
}
