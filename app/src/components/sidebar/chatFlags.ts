import { BoardsIcon, FeedIcon, RulesIcon, type AnimatedIcon } from '../icons';
import type { SidebarChatFlag } from './types';

/**
 * How each chat flag is shown: its icon at the right of the row and the
 * words a screen reader hears. Flags show in this order.
 */
export const CHAT_FLAGS: Record<SidebarChatFlag, { icon: AnimatedIcon; label: string }> = {
  scroll: { icon: FeedIcon, label: 'Scroll session' },
  rule: { icon: RulesIcon, label: 'Has a rule or scheduled task' },
  board: { icon: BoardsIcon, label: 'Saved to a board' },
};

/** The flags a chat has, in display order. */
export function orderedFlags(flags: readonly SidebarChatFlag[] = []): SidebarChatFlag[] {
  return (Object.keys(CHAT_FLAGS) as SidebarChatFlag[]).filter((flag) => flags.includes(flag));
}
