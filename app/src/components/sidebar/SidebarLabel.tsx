import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/**
 * A row's label. Text never wraps or shows "…": when it doesn't fit, it fades
 * out at the right edge (row.css, `data-overflow`). Text that fits is left
 * alone, with no fade.
 */
export function SidebarLabel({ children, className = 'sd-row__label' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [overflow, setOverflow] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setOverflow(el.scrollWidth > el.clientWidth + 0.5);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [children]);

  return (
    <span ref={ref} className={className} data-overflow={overflow || undefined}>
      {children}
    </span>
  );
}
