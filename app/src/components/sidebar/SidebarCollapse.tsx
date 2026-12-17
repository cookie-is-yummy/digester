import type { ReactNode } from 'react';
import { motion, type Transition, type Variants } from 'motion/react';
import './SidebarCollapse.css';

/** Height and fade of content as it opens and closes (here, and a pinned project coming or going: SidebarProjectList). */
export const collapse: Variants = {
  open: { height: 'auto', opacity: 1, transitionEnd: { overflow: 'visible' } },
  closed: { height: 0, opacity: 0, overflow: 'hidden' },
};
export const collapseTransition: Transition = { duration: 0.28, ease: [0.4, 0, 0.2, 1] };

export type SidebarCollapseProps = {
  open: boolean;
  /** For the toggle's aria-controls. */
  id?: string;
  className?: string;
  children: ReactNode;
};

/**
 * Box that opens and closes its content smoothly. Closed content stays in the
 * page (so it can animate) but can't be focused or clicked.
 * Used for a project's chats and for a section's contents.
 */
export function SidebarCollapse({ open, id, className, children }: SidebarCollapseProps) {
  return (
    <motion.div
      id={id}
      className={className ? `sd-collapse ${className}` : 'sd-collapse'}
      variants={collapse}
      initial={false}
      animate={open ? 'open' : 'closed'}
      transition={collapseTransition}
      inert={!open}
    >
      {children}
    </motion.div>
  );
}
