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
  /**
   * Shared id for the selection pill. Buttons with the same id pass one pill
   * between them, so selecting another item slides the pill over.
   */
  pillId?: string;
};

const pillSpring = { type: 'spring', stiffness: 520, damping: 40, mass: 0.8 } as const;

/**
 * One row in the top section of the sidebar: icon + label.
 *
 * Hovering the row (or focusing it from the keyboard) puts the icon into its
 * "hover" variant, so each icon plays its own animation. Selecting the row
 * moves the shared pill onto it.
 */
export function SidebarButton({
  icon: Icon,
  label,
  active = false,
  onSelect,
  action,
  pillId = 'sidebar-active-pill',
}: SidebarButtonProps) {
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
      onPointerEnter={() => setPointerInside(true)}
      onPointerLeave={() => setPointerInside(false)}
    >
      {active && (
        <motion.span
          className="sd-sidebar-button__pill"
          layoutId={pillId}
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={pillSpring}
        />
      )}
      <motion.span
        className="sd-sidebar-button__hover"
        initial={false}
        animate={{ opacity: engaged && !active ? 1 : 0 }}
        transition={{ duration: 0.15 }}
      />

      <motion.button
        type="button"
        className="sd-sidebar-button__main"
        aria-current={active ? 'page' : undefined}
        onClick={onSelect}
        onFocus={onFocus}
        onBlur={onBlur}
        initial={false}
        animate={engaged ? 'hover' : 'rest'}
        whileTap={{ scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 600, damping: 30 }}
      >
        <span className="sd-sidebar-button__icon">
          <Icon />
        </span>
        <span className="sd-sidebar-button__label">{label}</span>
      </motion.button>

      {action && (
        <motion.button
          type="button"
          className="sd-sidebar-button__action"
          aria-label={action.label}
          title={action.label}
          onClick={action.onClick}
          initial={false}
          animate={{ opacity: engaged || active ? 1 : 0, scale: engaged || active ? 1 : 0.8 }}
          whileHover={{ rotate: 90 }}
          whileTap={{ scale: 0.85 }}
          transition={{ type: 'spring', stiffness: 500, damping: 28 }}
          tabIndex={engaged || active ? 0 : -1}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </motion.button>
      )}
    </div>
  );
}
