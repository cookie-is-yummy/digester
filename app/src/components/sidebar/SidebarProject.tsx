import { useId, useState } from 'react';
import { motion, type Transition, type Variants } from 'motion/react';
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
  /** Called after the project is expanded or collapsed, e.g. to save it. */
  onExpandedChange?: (projectId: string, expanded: boolean) => void;
};

/** Height and fade of the chats as they open and close. */
const collapse: Variants = {
  open: { height: 'auto', opacity: 1, transitionEnd: { overflow: 'visible' } },
  closed: { height: 0, opacity: 0, overflow: 'hidden' },
};
const collapseTransition: Transition = { duration: 0.28, ease: [0.4, 0, 0.2, 1] };

/**
 * One project, drawn from data: its row, then its chats in a sub-list with
 * the guide line and "View all". Render one per entry in a list of projects.
 *
 * The project's icon expands and collapses the chats. It starts as the data
 * says (`expanded`, default true) and keeps its own state after that.
 */
export function SidebarProject({
  project, activeId, onSelect, menuOpenId, onMore, onViewAll, onExpandedChange,
}: SidebarProjectProps) {
  const { id, name, chats } = project;
  const [expanded, setExpanded] = useState(project.expanded ?? true);
  const listId = useId();
  const hasChats = chats.length > 0;

  const toggle = () => {
    setExpanded(!expanded);
    onExpandedChange?.(id, !expanded);
  };

  return (
    <div className="sd-project">
      <SidebarProjectItem
        name={name}
        active={activeId === id}
        onSelect={onSelect && (() => onSelect(id))}
        expanded={expanded}
        onToggle={hasChats ? toggle : undefined}
        controlsId={listId}
        menuOpen={menuOpenId === id}
        onMore={onMore && ((button) => onMore(id, button))}
      />
      {hasChats && (
        <motion.div
          id={listId}
          className="sd-project__chats"
          variants={collapse}
          initial={false}
          animate={expanded ? 'open' : 'closed'}
          transition={collapseTransition}
          inert={!expanded}
        >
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
        </motion.div>
      )}
    </div>
  );
}
