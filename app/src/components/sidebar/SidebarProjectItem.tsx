import type { PointerEvent } from 'react';
import { motion } from 'motion/react';
import { ProjectsIcon } from '../icons';
import { iconSpring } from '../icons/IconFrame';
import { ChevronGlyph, MoreGlyph } from './icons';
import { useRowEngagement } from './useRowEngagement';
import './row.css';
import { SidebarLabel } from './SidebarLabel';
import './SidebarProjectItem.css';

export type SidebarProjectItemProps = {
  name: string;
  /** Selected item. Only one item in a sidebar should be active at a time. */
  active?: boolean;
  onSelect?: () => void;
  /** Whether the project's chats are shown. */
  expanded?: boolean;
  /** Shows or hides the chats. Without it, the icon is not a button. */
  onToggle?: () => void;
  /** Id of the element the toggle shows and hides, for screen readers. */
  controlsId?: string;
  /** Opens the project's menu (rename, pin, delete…). The "…" button shows on hover. */
  onMore?: (button: HTMLButtonElement) => void;
  /** Keep the "…" button visible, e.g. while its menu is open. */
  menuOpen?: boolean;
  /** A press anywhere on the row (it may start a drag: SidebarProjectList). */
  onPointerDown?: (e: PointerEvent<HTMLDivElement>) => void;
};

/**
 * A project's own row: the Projects icon, the name in Inter Regular, and a
 * "…" button on hover. Usually rendered by SidebarProject, with its chats.
 *
 * The icon doubles as the expand/collapse button: hovering it swaps it for a
 * chevron in a small box, pointing down while the chats are shown and right
 * while they're hidden. Clicking the rest of the row selects the project.
 */
export function SidebarProjectItem({
  name, active = false, onSelect, expanded = true, onToggle, controlsId, onMore, menuOpen = false, onPointerDown,
}: SidebarProjectItemProps) {
  const { engaged, rowHandlers, focusHandlers } = useRowEngagement();
  const iconState = engaged ? 'hover' : 'rest';

  return (
    <div
      className="sd-row sd-project-item"
      data-active={active || undefined}
      data-engaged={engaged || undefined}
      data-pinned-trail={menuOpen || undefined}
      data-has-trail={onMore ? true : undefined}
      {...rowHandlers}
      {...focusHandlers}
      onPointerDown={onPointerDown}
    >
      <motion.button
        type="button"
        className="sd-row__main"
        aria-current={active ? 'page' : undefined}
        onClick={onSelect}
        initial={false}
        animate={iconState}
      >
        <span className="sd-row__icon">{!onToggle && <ProjectsIcon />}</span>
        <SidebarLabel>{name}</SidebarLabel>
      </motion.button>

      {onToggle && (
        <motion.button
          type="button"
          className="sd-project-item__toggle"
          aria-label={expanded ? `Collapse ${name}` : `Expand ${name}`}
          aria-expanded={expanded}
          aria-controls={controlsId}
          onClick={onToggle}
          initial={false}
          animate={iconState}
        >
          <span className="sd-project-item__icon">
            <ProjectsIcon />
          </span>
          <span className="sd-project-item__chevron">
            <motion.span
              className="sd-project-item__chevron-glyph"
              initial={false}
              animate={{ rotate: expanded ? 90 : 0 }}
              transition={iconSpring}
            >
              <ChevronGlyph />
            </motion.span>
          </span>
        </motion.button>
      )}

      {onMore && (
        <div className="sd-row__trail">
          <button
            type="button"
            className="sd-row__icon-button"
            aria-label={`More options for ${name}`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={(e) => onMore(e.currentTarget)}
            tabIndex={engaged || menuOpen ? 0 : -1}
          >
            <MoreGlyph />
          </button>
        </div>
      )}
    </div>
  );
}
