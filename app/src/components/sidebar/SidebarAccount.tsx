import { SectionChevronGlyph } from './icons';
import { SidebarLabel } from './SidebarLabel';
import { useRowEngagement } from './useRowEngagement';
import './row.css';
import './SidebarAccount.css';

export type SidebarAccountProps = {
  name: string;
  /** Plan shown after the name, e.g. "Max". */
  plan?: string;
  /** Letter in the avatar. Defaults to the name's first letter. */
  initial?: string;
  /** Opens account settings. */
  onOpen?: (button: HTMLButtonElement) => void;
  /** Keep the row highlighted, e.g. while the menu is open. */
  open?: boolean;
};

/**
 * The account row fixed at the bottom of the sidebar: avatar, name, plan and
 * a chevron, as drawn. Opens account settings.
 */
export function SidebarAccount({ name, plan, initial, onOpen, open = false }: SidebarAccountProps) {
  const { engaged, rowHandlers, focusHandlers } = useRowEngagement();
  return (
    <div className="sd-account">
      <div
        className="sd-row sd-account__row"
        data-engaged={engaged || undefined}
        data-pinned-trail={open || undefined}
        {...rowHandlers}
        {...focusHandlers}
      >
        <button
          type="button"
          className="sd-row__main"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={`Account settings: ${name}${plan ? `, ${plan} plan` : ''}`}
          onClick={(e) => onOpen?.(e.currentTarget)}
        >
          <span className="sd-account__avatar" aria-hidden="true">
            {(initial ?? name.charAt(0)).toUpperCase()}
          </span>
          <SidebarLabel className="sd-row__label sd-account__name">{name}</SidebarLabel>
          {plan && (
            <span className="sd-account__plan" aria-hidden="true">
              <span className="sd-account__dot">·</span>
              {plan}
            </span>
          )}
          <span className="sd-account__chevron" aria-hidden="true">
            <SectionChevronGlyph />
          </span>
        </button>
      </div>
    </div>
  );
}
