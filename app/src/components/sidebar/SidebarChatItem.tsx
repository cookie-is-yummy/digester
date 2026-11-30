import { useRef, type CSSProperties } from 'react';
import { CHAT_FLAGS, orderedFlags } from './chatFlags';
import { MoreGlyph } from './icons';
import { SidebarTooltip } from './SidebarTooltip';
import type { SidebarChatFlag } from './types';
import { useRowEngagement } from './useRowEngagement';
import './row.css';
import { SidebarLabel } from './SidebarLabel';
import './SidebarChatItem.css';

export type SidebarChatItemProps = {
  title: string;
  /** Shown under the title in the hover card, as "Oct 20" (with the year if not this year). */
  updatedAt?: Date;
  /** Small icons at the right of the row, e.g. ['rule', 'board']. See chatFlags.ts. */
  flags?: readonly SidebarChatFlag[];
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
 * A chat: its title, any flag icons at the right, a "…" button on hover
 * (which takes the flags' place), and a card beside the sidebar with the
 * full title and date.
 *
 * Place it in a SidebarSubList (inside a project) or a SidebarChatList
 * (Recents); the list sets the label column.
 */
export function SidebarChatItem({
  title, updatedAt, flags, active = false, onSelect, onMore, menuOpen = false,
}: SidebarChatItemProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const { engaged, rowHandlers, focusHandlers } = useRowEngagement();
  const shown = orderedFlags(flags);

  return (
    <div
      ref={rowRef}
      className="sd-row sd-chat-item"
      data-active={active || undefined}
      data-engaged={engaged || undefined}
      data-pinned-trail={menuOpen || undefined}
      data-has-trail={onMore ? true : undefined}
      data-flags={shown.length || undefined}
      style={shown.length ? ({ '--sd-flag-count': shown.length } as CSSProperties) : undefined}
      {...rowHandlers}
    >
      <button
        type="button"
        className="sd-row__main"
        aria-current={active ? 'page' : undefined}
        onClick={onSelect}
        {...focusHandlers}
      >
        <SidebarLabel>{title}</SidebarLabel>
        {shown.map((flag) => (
          <span key={flag} className="sd-visually-hidden">, {CHAT_FLAGS[flag].label}</span>
        ))}
      </button>

      {shown.length > 0 && (
        <div className="sd-chat-item__flags" aria-hidden="true">
          {shown.map((flag) => {
            const Icon = CHAT_FLAGS[flag].icon;
            return (
              <span key={flag} className="sd-chat-item__flag" data-flag={flag}>
                <Icon size={11.73} />
              </span>
            );
          })}
        </div>
      )}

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
