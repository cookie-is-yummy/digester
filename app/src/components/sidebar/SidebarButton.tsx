import { useState, type FocusEvent } from 'react';
import { motion } from 'motion/react';
import type { AnimatedIcon } from '../icons';
import './SidebarButton.css';

export type SidebarButtonAction = {
  /** Accessible name, e.g. "New rule". */
  label: string;
  onClick: () => void;
};

export type SidebarButtonProps = {
  icon: AnimatedIcon;
  label: string;
  /** Selected item. Only one item in a sidebar should be active at a time. */
  active?: boolean;
  onSelect?: () => void;
  /** Optional trailing "+" shown on hover or while active. */
  action?: SidebarButtonAction;
};

/**
 * One row in the top section of the sidebar: icon + label.
 *
 * Hovering the row (or focusing it from the keyboard) puts the icon into its
 * "hover" variant, so each icon plays its own small animation. Hover and
 * selection are plain background-colour fades, done in CSS.
 */
export function SidebarButton({ icon: Icon, label, active = false, onSelect, action }: SidebarButtonProps) {
  const [pointerInside, setPointerInside] = useState(false);
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const engaged = pointerInside || keyboardFocus;

  const onFocus = (e: FocusEvent<HTMLElement>) => {
    // Only keyboard focus counts as "hover"; a mouse click also focuses.
    if (e.currentTarget.matches(':focus-visible')) setKeyboardFocus(true);
  };
  const onBlur = () => setKeyboardFocus(false);

  return (
    <div
      className="sd-sidebar-button"
      data-active={active || undefined}
      data-engaged={engaged || undefined}
      onPointerEnter={() => setPointerInside(true)}
      onPointerLeave={() => setPointerInside(false)}
    >
      <motion.button
        type="button"
        className="sd-sidebar-button__main"
        aria-current={active ? 'page' : undefined}
        onClick={onSelect}
        onFocus={onFocus}
        onBlur={onBlur}
        initial={false}
        animate={engaged ? 'hover' : 'rest'}
      >
        <span className="sd-sidebar-button__icon">
          <Icon />
        </span>
        <span className="sd-sidebar-button__label">{label}</span>
      </motion.button>

      {action && (
        <button
          type="button"
          className="sd-sidebar-button__action"
          aria-label={action.label}
          title={action.label}
          onClick={action.onClick}
          tabIndex={engaged || active ? 0 : -1}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      )}
    </div>
  );
}
