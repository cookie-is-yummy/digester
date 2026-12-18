import { Fragment, useRef, useState, type ReactNode } from 'react';
import { HintButton } from '../tooltip/HintButton';
import { Menu, MenuDivider, MenuHeading, MenuItem, MenuOption } from '../menu/Menu';
import { ChevronDownGlyph } from '../menu/glyphs';
import { ExpandingSearch, type ExpandingSearchProps } from './ExpandingSearch';
import './RulesActions.css';

/** One of several choices, under a heading in a menu ("Status": All, Active, Paused…). */
export type RulesChoiceGroup = {
  id: string;
  title?: string;
  options: readonly { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
};

/** An on/off choice at the foot of a menu ("Include completed"). */
export type RulesToggle = {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
};

/** An icon button that opens a menu of choices (filter, sort). */
export type RulesMenuTool = {
  id: string;
  /** Its tooltip, accessible name and the menu's name: "Filter rules and tasks". */
  label: string;
  icon: ReactNode;
  groups: readonly RulesChoiceGroup[];
  toggles?: readonly RulesToggle[];
  /** Something other than the defaults is chosen: the button stays shaded. */
  active?: boolean;
  /** Choosing leaves the menu open, so several can be chosen in a row. Toggles always do. */
  keepOpen?: boolean;
  /** The menu's width in design px. */
  width?: number;
  /** Not for this tab: the button folds away (and back) rather than popping out, so nothing beside it jumps. */
  hidden?: boolean;
};

export type RulesNewChoice = {
  id: string;
  label: string;
  description?: string;
  onSelect: () => void;
};

/** A plain icon button after the menus ("As agents see it", "Settings"). */
export type RulesButtonTool = {
  id: string;
  /** Its tooltip and accessible name. */
  label: string;
  icon: ReactNode;
  onClick: () => void;
};

export type RulesActionsProps = {
  /** The search button, which opens into a search bar. */
  search?: Omit<ExpandingSearchProps, 'label'> & { label?: string };
  /** The icon buttons with menus after it (filter, sort). */
  menus?: readonly RulesMenuTool[];
  /** Icon buttons after those, that do one thing. */
  buttons?: readonly RulesButtonTool[];
  newLabel?: string;
  /** What "New task" offers: a menu. Or `onNew`, for a plain button ("New project"). Neither: no such button. */
  newChoices?: readonly RulesNewChoice[];
  onNew?: () => void;
};

function MenuToolButton({ tool }: { tool: RulesMenuTool }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <HintButton
        anchorRef={ref}
        label={tool.label}
        placement="above"
        className="sd-btn sd-btn--ghost sd-btn--icon sd-rules-actions__tool"
        aria-haspopup="menu"
        aria-expanded={open}
        data-open={open || undefined}
        data-active={tool.active || undefined}
        data-gone={tool.hidden || undefined}
        aria-hidden={tool.hidden || undefined}
        inert={tool.hidden || undefined}
        onClick={() => setOpen((o) => !o)}
      >
        {tool.icon}
      </HintButton>
      <Menu anchorRef={ref} open={open && !tool.hidden} onClose={() => setOpen(false)} placement="bottom-end" aria-label={tool.label} width={tool.width ?? 190}>
        {tool.groups.map((group, k) => (
          <Fragment key={group.id}>
            {k > 0 && <MenuDivider />}
            {group.title && <MenuHeading>{group.title}</MenuHeading>}
            {group.options.map((option) => (
              <MenuOption
                key={option.id}
                title={option.label}
                checked={group.value === option.id}
                keepOpen={tool.keepOpen}
                onSelect={() => group.onChange(option.id)}
              />
            ))}
          </Fragment>
        ))}
        {tool.toggles && tool.toggles.length > 0 && <MenuDivider />}
        {tool.toggles?.map((toggle) => (
          <MenuOption
            key={toggle.id}
            role="menuitemcheckbox"
            keepOpen
            title={toggle.label}
            description={toggle.description}
            checked={toggle.checked}
            onSelect={() => toggle.onChange(!toggle.checked)}
          />
        ))}
      </Menu>
    </>
  );
}

/**
 * The right of the Rules page's tab bar, as in rules.svg: search (opening
 * into a bar), icon buttons with menus of choices (filter, sort), each
 * naming itself in a tooltip, then the dark "New task ⌄" with its menu.
 * Everything in them comes from data.
 */
export function RulesActions({ search, menus = [], buttons = [], newLabel = 'New task', newChoices = [], onNew }: RulesActionsProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <div className="sd-rules-actions">
      {(search || menus.length > 0 || buttons.length > 0) && (
        <div className="sd-rules-actions__tools">
          {search && <ExpandingSearch label="Search" {...search} />}
          {menus.map((tool) => (
            <MenuToolButton key={tool.id} tool={tool} />
          ))}
          {buttons.map((tool) => (
            <HintButton key={tool.id} label={tool.label} placement="above" className="sd-btn sd-btn--ghost sd-btn--icon sd-rules-actions__tool" onClick={tool.onClick}>
              {tool.icon}
            </HintButton>
          ))}
        </div>
      )}
      {!onNew && newChoices.length === 0 ? null : onNew ? (
        <button type="button" className="sd-btn sd-btn--primary sd-rules-actions__new" onClick={onNew}>
          {newLabel}
        </button>
      ) : (
        <>
          <button
            ref={ref}
            type="button"
            className="sd-btn sd-btn--primary sd-rules-actions__new"
            aria-haspopup="menu"
            aria-expanded={open}
            data-open={open || undefined}
            onClick={() => setOpen((o) => !o)}
          >
            {newLabel}
            <span className="sd-rules-actions__chevron"><ChevronDownGlyph /></span>
          </button>
          <Menu anchorRef={ref} open={open} onClose={() => setOpen(false)} placement="bottom-end" aria-label={newLabel} width={232}>
            {newChoices.map((choice) => (
              <MenuItem key={choice.id} label={choice.label} description={choice.description} onSelect={choice.onSelect} />
            ))}
          </Menu>
        </>
      )}
    </div>
  );
}
