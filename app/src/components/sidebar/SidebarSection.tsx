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
};

/**
 * A small heading with a chevron beside it, and the rows under it. Clicking
 * the heading collapses the rows smoothly; the chevron turns from down to
 * right.
 */
export function SidebarSection({ title, children, defaultExpanded = true, onExpandedChange }: SidebarSectionProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const { engaged, rowHandlers, focusHandlers } = useRowEngagement();
  const bodyId = useId();

  const toggle = () => {
    setExpanded(!expanded);
    onExpandedChange?.(!expanded);
  };

  return (
    <section className="sd-section" aria-label={title}>
      <div className="sd-row sd-section__header" data-engaged={engaged || undefined} {...rowHandlers}>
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
      </div>
      <SidebarCollapse open={expanded} id={bodyId}>
        {children}
      </SidebarCollapse>
    </section>
  );
}
