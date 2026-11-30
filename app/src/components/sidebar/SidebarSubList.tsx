import type { ReactNode } from 'react';
import { SidebarViewAll } from './SidebarViewAll';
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
      {onViewAll && <SidebarViewAll onClick={onViewAll} />}
    </div>
  );
}
