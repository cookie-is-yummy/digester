import { useRef } from 'react';
import { MoreGlyph } from './icons';
import { SidebarTooltip } from './SidebarTooltip';
import { useRowEngagement } from './useRowEngagement';
import './row.css';
import './SidebarChatItem.css';

export type SidebarChatItemProps = {
  title: string;
  /** Shown under the title in the hover card, as "Oct 20" (with the year if not this year). */
  updatedAt?: Date;
  /** Selected item. Only one item in a sidebar should be active at a time. */
  active?: boolean;
  onSelect?: () => void;
  /** Opens the chat's menu (rename, move, delete…). The "…" button shows on hover. */
  onMore?: (button: HTMLButtonElement) => void;
  /** Keep the "…" button visible, e.g. while its menu is open. */
  menuOpen?: boolean;
};

export function formatShortDate(date: Date, now = new Date()): string {
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  });
}

/**
 * A chat inside a project: a title in the label column, a "…" button on
 * hover, and a card beside the sidebar with the full title and date.
 * Place it inside a SidebarSubList, which draws the guide line.
 */
export function SidebarChatItem({ title, updatedAt, active = false, onSelect, onMore, menuOpen = false }: SidebarChatItemProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const { engaged, rowHandlers, focusHandlers } = useRowEngagement();

  return (
    <div
      ref={rowRef}
      className="sd-row sd-chat-item"
      data-active={active || undefined}
      data-engaged={engaged || undefined}
      data-pinned-trail={menuOpen || undefined}
      data-has-trail={onMore ? true : undefined}
      {...rowHandlers}
    >
      <button
        type="button"
        className="sd-row__main"
        aria-current={active ? 'page' : undefined}
        onClick={onSelect}
        {...focusHandlers}
      >
        <span className="sd-row__label">{title}</span>
      </button>

      {onMore && (
        <div className="sd-row__trail">
          <button
            type="button"
            className="sd-row__icon-button"
            aria-label={`More options for ${title}`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={(e) => onMore(e.currentTarget)}
            tabIndex={engaged || active || menuOpen ? 0 : -1}
          >
            <MoreGlyph />
          </button>
        </div>
      )}

      <SidebarTooltip
        anchorRef={rowRef}
        engaged={engaged && !menuOpen}
        title={title}
        subtitle={updatedAt ? formatShortDate(updatedAt) : undefined}
      />
    </div>
  );
}
