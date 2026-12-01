import { useRef, useState, type ReactNode } from 'react';
import { Menu, MenuOption } from '../menu/Menu';
import { ChevronDownGlyph } from '../menu/glyphs';
import './RuleTopBar.css';

export type RuleTopBarProps = {
  /** The page it's under: "Rules". Clicking it goes back there. */
  parent: string;
  onBack: () => void;
  title: string;
  /** The other rules, to switch to from the title's menu. */
  siblings: readonly { id: string; title: string }[];
  currentId: string;
  onSwitch: (id: string) => void;
  /** At the right: buttons for the page (a project's search and pin). */
  end?: ReactNode;
};

/**
 * A rule page's top bar: "Rules / Calendar re-planner ⌄" over a hairline
 * across the main area, as the chat's top bar. The title opens a menu of the
 * other rules. With the sidebar hidden it starts clear of its corner icons.
 */
export function RuleTopBar({ parent, onBack, title, siblings, currentId, onSwitch, end }: RuleTopBarProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <nav className="sd-rule-top" aria-label="Breadcrumb">
      <ol className="sd-rule-top__crumbs">
        <li>
          <button type="button" className="sd-rule-top__parent" onClick={onBack}>
            {parent}
          </button>
        </li>
        <li className="sd-rule-top__slash" aria-hidden="true">/</li>
        <li className="sd-rule-top__current-cell">
          <button
            ref={ref}
            type="button"
            className="sd-rule-top__current"
            aria-current="page"
            aria-haspopup="menu"
            aria-expanded={open}
            data-open={open || undefined}
            onClick={() => setOpen((o) => !o)}
          >
            <span className="sd-rule-top__title">{title}</span>
            <span className="sd-rule-top__chevron"><ChevronDownGlyph /></span>
          </button>
          <Menu
            anchorRef={ref}
            open={open}
            onClose={() => setOpen(false)}
            placement="bottom-start"
            aria-label={`Other ${parent.toLowerCase()}`}
            width={240}
            initialFocus='[aria-checked="true"]'
          >
            {siblings.map((s) => (
              <MenuOption key={s.id} title={s.title} checked={s.id === currentId} onSelect={() => onSwitch(s.id)} />
            ))}
          </Menu>
        </li>
      </ol>
      {end && <div className="sd-rule-top__end">{end}</div>}
    </nav>
  );
}
