import { useRef, useState, type ReactNode } from 'react';
import { HintButton } from '../tooltip/HintButton';
import { Menu, MenuItem } from '../menu/Menu';
import { ChevronDownGlyph } from '../menu/glyphs';
import './RulesActions.css';

export type RulesTool = {
  id: string;
  /** Its tooltip and accessible name: "Search rules and tasks". */
  label: string;
  icon: ReactNode;
  onClick: () => void;
  /** Its panel or menu is open, or it's narrowing the list: shown pressed. */
  active?: boolean;
};

export type RulesNewChoice = {
  id: string;
  label: string;
  description?: string;
  onSelect: () => void;
};

export type RulesActionsProps = {
  /** The icon buttons before "New task" (search, filter, sort). */
  tools?: readonly RulesTool[];
  newLabel?: string;
  /** What "New task" offers. */
  newChoices: readonly RulesNewChoice[];
};

/**
 * The right of the Rules page's tab bar, as in rules.svg: icon buttons that
 * name themselves in a tooltip, then the dark "New task ⌄" button with its
 * menu.
 */
export function RulesActions({ tools = [], newLabel = 'New task', newChoices }: RulesActionsProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <div className="sd-rules-actions">
      {tools.length > 0 && (
        <div className="sd-rules-actions__tools">
          {tools.map((tool) => (
            <HintButton
              key={tool.id}
              label={tool.label}
              placement="above"
              className="sd-rules-actions__tool"
              aria-pressed={tool.active ?? undefined}
              onClick={tool.onClick}
            >
              {tool.icon}
            </HintButton>
          ))}
        </div>
      )}
      <button
        ref={ref}
        type="button"
        className="sd-rules-actions__new"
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
    </div>
  );
}
