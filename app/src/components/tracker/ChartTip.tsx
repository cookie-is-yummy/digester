import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Where a tip points: the middle of the top edge of what it describes, in window coordinates. */
export type TipAt = { x: number; y: number; content: ReactNode } | null;

/** The tip at the top-middle of an element. */
export const tipAbove = (el: Element, content: ReactNode): TipAt => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top, content };
};

/**
 * A chart's hover tip: the hint card (Tooltip.css), a little above the mark,
 * with a title line and a muted second line. In a portal so nothing clips it.
 * It points at where the mark was, so scrolling hides it until the next one.
 */
export function ChartTip({ tip }: { tip: TipAt }) {
  const [scrolledOff, setScrolledOff] = useState<TipAt>(null);
  useEffect(() => {
    if (!tip) return;
    const hide = () => setScrolledOff(tip);
    window.addEventListener('scroll', hide, { capture: true, passive: true });
    return () => window.removeEventListener('scroll', hide, { capture: true });
  }, [tip]);
  if (!tip || tip === scrolledOff) return null;
  return createPortal(
    <div className="sd-hint sd-chart-tip" role="tooltip" style={{ left: tip.x, top: tip.y }}>
      {tip.content}
    </div>,
    document.body,
  );
}
