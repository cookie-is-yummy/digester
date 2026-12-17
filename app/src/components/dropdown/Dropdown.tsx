import { useRef, useState } from 'react';
import { Menu, MenuOption } from '../menu/Menu';

export type DropdownOption<T extends string> = { value: T; label: string; description?: string; disabled?: boolean };

export type DropdownProps<T extends string> = {
  value: T;
  options: readonly DropdownOption<T>[];
  onChange: (value: T) => void;
  /** Its name for screen readers, when no visible label names it. */
  label: string;
  /** Ghost: no fill until pointed at, for a dropdown in a toolbar or a line of text. */
  variant?: 'secondary' | 'ghost';
  disabled?: boolean;
  /** The menu's width in design px; otherwise it fits its options. */
  width?: number;
};

/**
 * The design system's dropdown: a button showing the choice, with a chevron, that opens the app's own menu
 * (never the browser's list, which can't take the app's look). Used for any one-of-several choice.
 */
export function Dropdown<T extends string>({ value, options, onChange, label, variant = 'secondary', disabled = false, width }: DropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement | null>(null);
  const current = options.find((o) => o.value === value);
  return (
    <>
      <button
        ref={anchor}
        type="button"
        className={`sd-select${variant === 'ghost' ? ' sd-select--ghost' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${label}: ${current?.label ?? 'none'}`}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="sd-select__value">{current?.label ?? 'Choose…'}</span>
        <span className="sd-select__chevron" aria-hidden="true">
          <svg viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round">
            <path d="M2.5 3.75L5 6.25L7.5 3.75" />
          </svg>
        </span>
      </button>
      <Menu open={open} onClose={() => setOpen(false)} anchorRef={anchor} placement="bottom-start" width={width} aria-label={label}>
        {options
          .filter((o) => !o.disabled)
          .map((o) => (
            <MenuOption key={o.value} title={o.label} description={o.description} checked={o.value === value} onSelect={() => onChange(o.value)} />
          ))}
      </Menu>
    </>
  );
}
