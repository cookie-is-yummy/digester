import { useRef, useState } from 'react';
import { Menu, MenuOption } from '../menu/Menu';
import { ChevronDownGlyph } from '../menu/glyphs';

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
 * A choice in a form ("Schedule ⌄", "Daily ⌄"): a filled field showing the
 * chosen option, opening a menu of the rest. The chevron turns over while
 * the menu is open.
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
        className="sd-rule-select"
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
        <span className="sd-rule-select__value">{chosen?.label ?? placeholder}</span>
        <span className="sd-rule-select__chevron"><ChevronDownGlyph /></span>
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
