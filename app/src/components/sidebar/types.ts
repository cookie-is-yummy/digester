import type { AnimatedIcon } from '../icons';

/*
 * Plain data the sidebar is drawn from. To add a project, a chat or a nav
 * item, add an entry; no component code changes.
 *
 * Ids are shared across the whole sidebar (nav items, projects and chats),
 * because one selection and one open menu cover all of them. Keep them unique.
 */

export type SidebarNavItemData = {
  id: string;
  label: string;
  icon: AnimatedIcon;
  /** Accessible name of the trailing "+", e.g. "New project". Omit for no "+". */
  action?: string;
  /** Letter of the ⌘/Ctrl shortcut shown on hover, e.g. "N". */
  shortcutKey?: string;
  /** Something's new there: a small blue dot at the row's right (hidden by the shortcut or "+" on hover). */
  updated?: boolean;
};

/**
 * Things a chat can be flagged with. Each shows a small icon at the right of
 * the chat's row. The icon and wording for each live in chatFlags.ts; to add
 * a flag, add its name here and an entry there.
 */
export type SidebarChatFlag = 'scroll' | 'rule' | 'board';

export type SidebarChatData = {
  id: string;
  title: string;
  /** Shown in the hover card. */
  updatedAt?: Date;
  /** E.g. ['scroll'] for a scroll session, ['rule'] when the chat has a rule or scheduled task, ['board'] when it's on a board. */
  flags?: SidebarChatFlag[];
};

export type SidebarProjectData = {
  id: string;
  name: string;
  /** Most recent first. Shown in the list under the project. */
  chats: SidebarChatData[];
  /** It has more chats than are listed: a "View all" row ends the list. */
  more?: boolean;
  /** Whether its chats start shown. Defaults to true; the user can toggle it after. */
  expanded?: boolean;
};
