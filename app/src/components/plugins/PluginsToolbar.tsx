import { Fragment, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { HintButton } from '../tooltip/HintButton';
import { Menu, MenuDivider, MenuItem, MenuOption } from '../menu/Menu';
import { ChevronDownGlyph } from '../menu/glyphs';
import { CloseGlyph, FilterToolGlyph } from '../rules/glyphs';
import { SearchGlyph } from './glyphs';
import '../rules/RulesActions.css';
import './PluginsToolbar.css';

export type ToolbarChoice = { id: string; label: string };

export type ToolbarAddChoice = {
  id: string;
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
};

export type PluginsToolbarProps = {
  search: { value: string; onChange: (value: string) => void; placeholder?: string };
  /** The type toggles ("All", "Social media", "Integrations"): one is chosen. */
  kinds?: { options: readonly ToolbarChoice[]; value: string; onChange: (id: string) => void };
  /** The filter button's menu: each choice on or off ("Verified", "Community"); none on shows everything. */
  filters?: { label: string; options: readonly ToolbarChoice[]; value: ReadonlySet<string>; onChange: (id: string, on: boolean) => void };
  /** What "Add ⌄" offers, in groups with a line between them. */
  add?: { label?: string; groups: readonly (readonly ToolbarAddChoice[])[] };
};

/**
 * The bar under a Plugins page's heading: the search, which takes the room
 * left; the type toggles; the filter (shaded while it's on); and the dark
 * "Add ⌄". Each part is left out when not given. All from data.
 */
export function PluginsToolbar({ search, kinds, filters, add }: PluginsToolbarProps) {
  return (
    <div className="sd-plugins-toolbar">
      <SearchBar {...search} />
      {(kinds || filters || add) && (
        <div className="sd-plugins-toolbar__end">
          {kinds && <Toggles {...kinds} />}
          {filters && <FilterButton {...filters} />}
          {add && <AddButton {...add} />}
        </div>
      )}
    </div>
  );
}

function SearchBar({ value, onChange, placeholder = 'Search' }: PluginsToolbarProps['search']) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <label className="sd-plugins-search">
      <span className="sd-plugins-search__icon"><SearchGlyph /></span>
      <input
        ref={input}
        className="sd-plugins-search__input"
        type="search"
        value={value}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && value) {
            e.preventDefault();
            onChange('');
          }
        }}
      />
      {value && (
        <button
          type="button"
          className="sd-plugins-search__clear"
          aria-label="Clear the search"
          onClick={() => {
            onChange('');
            input.current?.focus();
          }}
        >
          <CloseGlyph />
        </button>
      )}
    </label>
  );
}

/** One of a few, as a row of buttons in a well; the arrow keys move between them. */
function Toggles({ options, value, onChange }: NonNullable<PluginsToolbarProps['kinds']>) {
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const i = options.findIndex((o) => o.id === value);
    const next = options[(i + step + options.length) % options.length];
    onChange(next.id);
    (e.currentTarget.querySelector(`[data-id="${next.id}"]`) as HTMLElement | null)?.focus();
  };
  return (
    <div className="sd-plugins-toggles" role="radiogroup" aria-label="Type" onKeyDown={onKeyDown}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          data-id={o.id}
          aria-checked={o.id === value}
          tabIndex={o.id === value ? 0 : -1}
          className="sd-plugins-toggles__option"
          onClick={() => onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function FilterButton({ label, options, value, onChange }: NonNullable<PluginsToolbarProps['filters']>) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <HintButton
        anchorRef={ref}
        label={label}
        placement="above"
        className="sd-rules-actions__tool sd-plugins-toolbar__tool"
        aria-haspopup="menu"
        aria-expanded={open}
        data-open={open || undefined}
        data-active={value.size > 0 || undefined}
        onClick={() => setOpen((o) => !o)}
      >
        <FilterToolGlyph />
      </HintButton>
      <Menu anchorRef={ref} open={open} onClose={() => setOpen(false)} placement="bottom-end" offset={6} aria-label={label} width={150}>
        {options.map((o) => (
          <MenuOption
            key={o.id}
            role="menuitemcheckbox"
            keepOpen
            title={o.label}
            checked={value.has(o.id)}
            onSelect={() => onChange(o.id, !value.has(o.id))}
          />
        ))}
      </Menu>
    </>
  );
}

function AddButton({ label = 'Add', groups }: NonNullable<PluginsToolbarProps['add']>) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        ref={ref}
        type="button"
        className="sd-rules-actions__new sd-plugins-toolbar__add"
        aria-haspopup="menu"
        aria-expanded={open}
        data-open={open || undefined}
        onClick={() => setOpen((o) => !o)}
      >
        {label}
        <span className="sd-rules-actions__chevron"><ChevronDownGlyph /></span>
      </button>
      <Menu anchorRef={ref} open={open} onClose={() => setOpen(false)} placement="bottom-end" offset={6} aria-label={label} width={210}>
        {groups.map((group, k) => (
          <Fragment key={group[0]?.id ?? k}>
            {k > 0 && <MenuDivider />}
            {group.map((c) => (
              <MenuItem key={c.id} label={c.label} icon={c.icon} onSelect={c.onSelect} />
            ))}
          </Fragment>
        ))}
      </Menu>
    </>
  );
}
