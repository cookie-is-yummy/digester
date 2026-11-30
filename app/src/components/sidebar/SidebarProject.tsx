import { SidebarChatItem } from './SidebarChatItem';
import { SidebarProjectItem } from './SidebarProjectItem';
import { SidebarSubList } from './SidebarSubList';
import type { SidebarProjectData } from './types';
import './SidebarProject.css';

export type SidebarProjectProps = {
  project: SidebarProjectData;
  /** Id of the selected item in the whole sidebar (a project, a chat, or anything else). */
  activeId?: string | null;
  /** Called with the id of the project or chat that was clicked. */
  onSelect?: (id: string) => void;
  /** Id of the project or chat whose menu is open, if any. */
  menuOpenId?: string | null;
  /** "…" clicked on the project or one of its chats. */
  onMore?: (id: string, button: HTMLButtonElement) => void;
  /** "View all" clicked. Omit to hide the row. */
  onViewAll?: (projectId: string) => void;
};

/**
 * One project, drawn from data: its row, then its chats in a sub-list with
 * the guide line and "View all". Render one per entry in a list of projects.
 */
export function SidebarProject({ project, activeId, onSelect, menuOpenId, onMore, onViewAll }: SidebarProjectProps) {
  const { id, name, chats, expanded = true } = project;
  const showChats = expanded && chats.length > 0;

  return (
    <div className="sd-project" data-expanded={showChats || undefined}>
      <SidebarProjectItem
        name={name}
        active={activeId === id}
        onSelect={onSelect && (() => onSelect(id))}
        menuOpen={menuOpenId === id}
        onMore={onMore && ((button) => onMore(id, button))}
      />
      {showChats && (
        <SidebarSubList aria-label={`${name} chats`} onViewAll={onViewAll && (() => onViewAll(id))}>
          {chats.map((chat) => (
            <SidebarChatItem
              key={chat.id}
              title={chat.title}
              updatedAt={chat.updatedAt}
              active={activeId === chat.id}
              onSelect={onSelect && (() => onSelect(chat.id))}
              menuOpen={menuOpenId === chat.id}
              onMore={onMore && ((button) => onMore(chat.id, button))}
            />
          ))}
        </SidebarSubList>
      )}
    </div>
  );
}
