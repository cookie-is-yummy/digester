import { useRowEngagement } from './useRowEngagement';
import './row.css';
import './SidebarViewAll.css';

/** Muted "View all" row at the end of a list of chats. */
export function SidebarViewAll({ onClick }: { onClick: () => void }) {
  const { engaged, rowHandlers, focusHandlers } = useRowEngagement();
  return (
    <div className="sd-row sd-view-all" data-engaged={engaged || undefined} {...rowHandlers}>
      <button type="button" className="sd-row__main" onClick={onClick} {...focusHandlers}>
        <span className="sd-row__label">View all</span>
      </button>
    </div>
  );
}
