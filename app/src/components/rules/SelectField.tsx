import { useRef, useState } from 'react';
import { Menu, MenuOption } from '../menu/Menu';

export type SelectChoice = { id: string; label: string; description?: string };

export type SelectFieldProps = {
  /** Its accessible name: "Runs on". */
  label: string;
  value: string;
  options: readonly SelectChoice[];
  onChange: (id: string) => void;
  /** Shown when the value isn't one of the options ("Custom"). */
  placeholder?: string;
  /** The menu's width in design px. */
  width?: number;
  /** Marks it for the editor to focus (data-field). */
  field?: string;
};

/**
 * A choice in a form ("Schedule ⌄", "Daily ⌄"): the design system's dropdown
 * (`.sd-select`, as `<Dropdown>`), kept for its `field` mark, its placeholder
 * and the ↓ key that opens it.
 */
export function SelectField({ label, value, options, onChange, placeholder = 'Choose', width = 180, field }: SelectFieldProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const chosen = options.find((o) => o.id === value);
  return (
    <>
      <button
        ref={ref}
        type="button"
        className="sd-select"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${label}: ${chosen?.label ?? placeholder}`}
        data-open={open || undefined}
        data-field={field}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span className="sd-select__value">{chosen?.label ?? placeholder}</span>
        <span className="sd-select__chevron" aria-hidden="true">
          {/* The system dropdown's own chevron (Dropdown.tsx), so the two sit alike. */}
          <svg viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round">
            <path d="M2.5 3.75L5 6.25L7.5 3.75" />
          </svg>
        </span>
      </button>
      <Menu
        anchorRef={ref}
        open={open}
        onClose={() => setOpen(false)}
        placement="bottom-start"
        aria-label={label}
        width={width}
        initialFocus='[aria-checked="true"]'
      >
        {options.map((o) => (
          <MenuOption key={o.id} title={o.label} description={o.description} checked={o.id === value} onSelect={() => onChange(o.id)} />
        ))}
      </Menu>
    </>
  );
}
