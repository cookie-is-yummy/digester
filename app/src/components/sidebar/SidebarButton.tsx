import { motion } from 'motion/react';
import type { AnimatedIcon } from '../icons';
import { PlusGlyph } from './icons';
import { useRowEngagement } from './useRowEngagement';
import './row.css';
import { SidebarLabel } from './SidebarLabel';
import './SidebarButton.css';

export type SidebarButtonAction = {
  /** Accessible name, e.g. "New project". */
  label: string;
  onClick: () => void;
};

export type SidebarButtonProps = {
  icon: AnimatedIcon;
  label: string;
  /** Selected item. Only one item in a sidebar should be active at a time. */
  active?: boolean;
  onSelect?: () => void;
  /** Trailing "+" shown on hover or while active (e.g. Projects, Boards, Rules). */
  action?: SidebarButtonAction;
  /**
   * Keyboard shortcut hint shown on hover, one string per key,
   * e.g. [modKey(), 'N']. Display only: the app registers the shortcut.
   */
  shortcut?: string[];
  /** Something new there (Context's updates): a small count at the right, until the row is pointed at. */
  count?: number;
};

/** "⌘" on Apple platforms, "Ctrl" elsewhere. */
export function modKey(): string {
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
    navigator.platform;
  return /mac|iphone|ipad/i.test(platform) ? '⌘' : 'Ctrl';
}

/**
 * One row in the top section of the sidebar: icon + label, with an optional
 * trailing "+" or shortcut hint.
 *
 * Hovering the row (or focusing it from the keyboard) puts the icon into its
 * "hover" variant, so each icon plays its own small animation. Hover and
 * selection are plain background-colour fades, done in CSS.
 */
export function SidebarButton({ icon: Icon, label, active = false, onSelect, action, shortcut, count }: SidebarButtonProps) {
  const { engaged, rowHandlers, focusHandlers } = useRowEngagement();

  return (
    <div
      className="sd-row"
      data-active={active || undefined}
      data-engaged={engaged || undefined}
      data-has-trail={action || shortcut ? true : undefined}
      {...rowHandlers}
      {...focusHandlers}
    >
      <motion.button
        type="button"
        className="sd-row__main"
        aria-current={active ? 'page' : undefined}
        aria-keyshortcuts={shortcut ? shortcut.join('+').replace('⌘', 'Meta').replace('Ctrl', 'Control') : undefined}
        onClick={onSelect}
        initial={false}
        animate={engaged ? 'hover' : 'rest'}
      >
        <span className="sd-row__icon">
          <Icon />
        </span>
        <SidebarLabel>{label}</SidebarLabel>
        {count ? (
          <span className="sd-sidebar-button__count" aria-label={`${count} new`}>
            {count > 99 ? '99+' : count}
          </span>
        ) : null}
      </motion.button>

      {(action || shortcut) && (
        <div className="sd-row__trail">
          {shortcut && (
            <span className="sd-sidebar-button__shortcut" aria-hidden="true">
              {shortcut.map((key) => (
                <span key={key}>{key}</span>
              ))}
            </span>
          )}
          {action && (
            <button
              type="button"
              className="sd-row__icon-button"
              aria-label={action.label}
              title={action.label}
              onClick={action.onClick}
              tabIndex={engaged ? 0 : -1}
            >
              <PlusGlyph />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
