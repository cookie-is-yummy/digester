import { useId, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { iconSpring } from '../icons/IconFrame';
import { SidebarCollapse } from './SidebarCollapse';
import { SectionChevronGlyph } from './icons';
import { useRowEngagement } from './useRowEngagement';
import './row.css';
import './SidebarSection.css';

export type SidebarSectionProps = {
  /** Small heading, e.g. "Pinned". */
  title: string;
  /** Usually SidebarProject or SidebarChatItem rows. */
  children: ReactNode;
  /** Whether the contents start shown. Defaults to true. */
  defaultExpanded?: boolean;
  /** Called after the section is expanded or collapsed, e.g. to save it. */
  onExpandedChange?: (expanded: boolean) => void;
  /** Small button at the right of the heading, shown on hover, e.g. a filter. */
  action?: SidebarSectionAction;
};

export type SidebarSectionAction = {
  /** Accessible name, e.g. "Filter chats". */
  label: string;
  icon: ReactNode;
  onClick: (button: HTMLButtonElement) => void;
  /** Keep the button visible, e.g. while its menu is open. */
  open?: boolean;
};

/**
 * A small heading with a chevron beside it, and the rows under it. Clicking
 * the heading collapses the rows smoothly; the chevron turns from down to
 * right. An optional button (e.g. a filter) shows at the right on hover.
 */
export function SidebarSection({ title, children, defaultExpanded = true, onExpandedChange, action }: SidebarSectionProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const { engaged, rowHandlers, focusHandlers } = useRowEngagement();
  const bodyId = useId();

  const toggle = () => {
    setExpanded(!expanded);
    onExpandedChange?.(!expanded);
  };

  return (
    <section className="sd-section" aria-label={title}>
      <div
        className="sd-row sd-section__header"
        data-engaged={engaged || undefined}
        data-pinned-trail={action?.open || undefined}
        data-has-trail={action ? true : undefined}
        {...rowHandlers}
      >
        <button
          type="button"
          className="sd-row__main"
          aria-expanded={expanded}
          aria-controls={bodyId}
          onClick={toggle}
          {...focusHandlers}
        >
          <span className="sd-section__title">{title}</span>
          <motion.span
            className="sd-section__chevron"
            initial={false}
            animate={{ rotate: expanded ? 0 : -90 }}
            transition={iconSpring}
          >
            <SectionChevronGlyph />
          </motion.span>
        </button>
        {action && (
          <div className="sd-row__trail">
            <button
              type="button"
              className="sd-row__icon-button"
              aria-label={action.label}
              title={action.label}
              aria-haspopup="menu"
              aria-expanded={action.open ?? false}
              onClick={(e) => action.onClick(e.currentTarget)}
              tabIndex={engaged || action.open ? 0 : -1}
            >
              {action.icon}
            </button>
          </div>
        )}
      </div>
      <SidebarCollapse open={expanded} id={bodyId}>
        {children}
      </SidebarCollapse>
    </section>
  );
}
