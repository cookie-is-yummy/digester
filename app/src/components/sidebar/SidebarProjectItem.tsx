import { motion } from 'motion/react';
import { ProjectsIcon } from '../icons';
import { MoreGlyph } from './icons';
import { useRowEngagement } from './useRowEngagement';
import './row.css';
import './SidebarProjectItem.css';

export type SidebarProjectItemProps = {
  name: string;
  /** Selected item. Only one item in a sidebar should be active at a time. */
  active?: boolean;
  onSelect?: () => void;
  /** Opens the project's menu (rename, pin, delete…). The "…" button shows on hover. */
  onMore?: (button: HTMLButtonElement) => void;
  /** Keep the "…" button visible, e.g. while its menu is open. */
  menuOpen?: boolean;
};

/**
 * A project's own row: the Projects icon, the name in Inter Regular, and a
 * "…" button on hover. Usually rendered by SidebarProject, with its chats.
 */
export function SidebarProjectItem({ name, active = false, onSelect, onMore, menuOpen = false }: SidebarProjectItemProps) {
  const { engaged, rowHandlers, focusHandlers } = useRowEngagement();

  return (
    <div
      className="sd-row sd-project-item"
      data-active={active || undefined}
      data-engaged={engaged || undefined}
      data-pinned-trail={menuOpen || undefined}
      data-has-trail={onMore ? true : undefined}
      {...rowHandlers}
    >
      <motion.button
        type="button"
        className="sd-row__main"
        aria-current={active ? 'page' : undefined}
        onClick={onSelect}
        {...focusHandlers}
        initial={false}
        animate={engaged ? 'hover' : 'rest'}
      >
        <span className="sd-row__icon">
          <ProjectsIcon />
        </span>
        <span className="sd-row__label">{name}</span>
      </motion.button>

      {onMore && (
        <div className="sd-row__trail">
          <button
            type="button"
            className="sd-row__icon-button"
            aria-label={`More options for ${name}`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={(e) => onMore(e.currentTarget)}
            tabIndex={engaged || active || menuOpen ? 0 : -1}
          >
            <MoreGlyph />
          </button>
        </div>
      )}
    </div>
  );
}
