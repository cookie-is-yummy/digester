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
};

export type SidebarChatData = {
  id: string;
  title: string;
  /** Shown in the hover card. */
  updatedAt?: Date;
};

export type SidebarProjectData = {
  id: string;
  name: string;
  /** Most recent first. Shown in the list under the project. */
  chats: SidebarChatData[];
  /** Whether its chats start shown. Defaults to true; the user can toggle it after. */
  expanded?: boolean;
};
