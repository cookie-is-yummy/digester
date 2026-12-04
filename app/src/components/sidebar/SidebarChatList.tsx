import { SidebarChatItem } from './SidebarChatItem';
import { SidebarViewAll } from './SidebarViewAll';
import type { SidebarChatData } from './types';
import './SidebarChatList.css';

export type SidebarChatListProps = {
  chats: SidebarChatData[];
  /** Id of the selected item in the whole sidebar. */
  activeId?: string | null;
  onSelect?: (id: string) => void;
  /** Id of the chat whose menu is open, if any. */
  menuOpenId?: string | null;
  onMore?: (id: string, button: HTMLButtonElement) => void;
  /** Adds a muted "View all" row at the end. */
  onViewAll?: () => void;
  'aria-label'?: string;
};

/**
 * A flat list of chats drawn from data, e.g. Recents: no icons, titles lined
 * up with the section heading, flags at the right.
 */
export function SidebarChatList({
  chats, activeId, onSelect, menuOpenId, onMore, onViewAll, 'aria-label': ariaLabel,
}: SidebarChatListProps) {
  return (
    <div className="sd-chat-list" role="group" aria-label={ariaLabel}>
      {chats.map((chat) => (
        <SidebarChatItem
          key={chat.id}
          title={chat.title}
          updatedAt={chat.updatedAt}
          flags={chat.flags}
          active={activeId === chat.id}
          onSelect={onSelect && (() => onSelect(chat.id))}
          menuOpen={menuOpenId === chat.id}
          onMore={onMore && ((button) => onMore(chat.id, button))}
        />
      ))}
      {onViewAll && <SidebarViewAll onClick={onViewAll} />}
    </div>
  );
}
