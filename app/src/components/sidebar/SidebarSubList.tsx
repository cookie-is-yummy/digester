import type { ReactNode } from 'react';
import { useRowEngagement } from './useRowEngagement';
import './row.css';
import './SidebarSubList.css';

export type SidebarSubListProps = {
  /** Usually SidebarChatItem rows. */
  children: ReactNode;
  /** Adds a muted "View all" row at the end. */
  onViewAll?: () => void;
  'aria-label'?: string;
};

/**
 * The indented list under a project: a faint vertical guide line under the
 * project's icon, with the rows beside it. The line stays visible over a
 * hovered or selected row.
 */
export function SidebarSubList({ children, onViewAll, 'aria-label': ariaLabel }: SidebarSubListProps) {
  return (
    <div className="sd-sub-list" role="group" aria-label={ariaLabel}>
      {children}
      {onViewAll && <ViewAllRow onClick={onViewAll} />}
    </div>
  );
}

function ViewAllRow({ onClick }: { onClick: () => void }) {
  const { engaged, rowHandlers, focusHandlers } = useRowEngagement();
  return (
    <div className="sd-row sd-sub-list__view-all" data-engaged={engaged || undefined} {...rowHandlers}>
      <button type="button" className="sd-row__main" onClick={onClick} {...focusHandlers}>
        <span className="sd-row__label">View all</span>
      </button>
    </div>
  );
}
