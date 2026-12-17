import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import './Sidebar.css';

export type SidebarProps = {
  /** Fixed at the top, e.g. SidebarTopBar. */
  top?: ReactNode;
  /** Fixed at the bottom, e.g. SidebarAccount. */
  footer?: ReactNode;
  /** Everything that scrolls: nav, sections. */
  children: ReactNode;
  'aria-label'?: string;
};

/**
 * The sidebar's frame: a bar fixed at the top, one at the bottom, and the
 * rest scrolling between them. A hairline appears under the top bar once
 * the list has scrolled under it; the bottom bar always has one.
 */
export function Sidebar({ top, footer, children, 'aria-label': ariaLabel = 'Sidebar' }: SidebarProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ above: false, below: false });

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => {
      const above = el.scrollTop > 0;
      const below = el.scrollTop + el.clientHeight < el.scrollHeight - 1;
      setEdges((prev) => (prev.above === above && prev.below === below ? prev : { above, below }));
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    // Content changes height as sections and projects open and close.
    const observer = new ResizeObserver(update);
    observer.observe(el);
    for (const child of el.children) observer.observe(child);
    return () => {
      el.removeEventListener('scroll', update);
      observer.disconnect();
    };
  }, []);

  return (
    <aside
      className="sd-sidebar"
      data-sd-sidebar
      aria-label={ariaLabel}
      data-scrolled={edges.above || undefined}
      data-more-below={edges.below || undefined}
    >
      {top && <div className="sd-sidebar__top">{top}</div>}
      {/* layoutScroll: rows dragged or moving (SidebarProjectList) are measured with the list's scroll. */}
      <motion.div ref={scrollRef} layoutScroll className="sd-sidebar__scroll sd-scroll">
        <div className="sd-sidebar__content">{children}</div>
      </motion.div>
      {footer && <div className="sd-sidebar__footer">{footer}</div>}
    </aside>
  );
}
