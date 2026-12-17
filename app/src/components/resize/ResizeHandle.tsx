import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import type { PanelWidth } from './usePanelWidth';
import './ResizeHandle.css';

export type ResizeHandleProps = {
  panel: PanelWidth;
  /** Which way the pointer moves to widen the panel: 'right' for a panel at the left (the sidebar), 'left' for one at the right. */
  grow: 'right' | 'left';
  /** Its accessible name, e.g. "Resize the sidebar". */
  label: string;
  /** The panel's id, for screen readers. */
  controls?: string;
  className?: string;
};

/** Design px per arrow-key press (Shift: four times as far). */
const STEP = 8;

/**
 * The edge of a side panel, which can be dragged to make it wider or
 * narrower. Pointed at, a thin line fades in along the edge; while it's
 * dragged the line stays and the panel follows the pointer. A double-click
 * puts it back to its default width. From the keyboard it's a separator: the
 * arrow keys widen and narrow it, Home and End go to its narrowest and widest.
 */
export function ResizeHandle({ panel, grow, label, controls, className }: ResizeHandleProps) {
  const drag = useRef<{ x: number; width: number; scale: number } | null>(null);
  const sign = grow === 'right' ? 1 : -1;

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    // Screen px per design px: the root font size over 16 (vite.config.ts).
    const scale = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
    drag.current = { x: e.clientX, width: panel.width, scale };
    panel.setResizing(true);
    document.documentElement.setAttribute('data-sd-resizing', '');
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    panel.set(d.width + (sign * (e.clientX - d.x)) / d.scale);
  };
  const end = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    panel.set(d.width + (sign * (e.clientX - d.x)) / d.scale, true);
    panel.setResizing(false);
    document.documentElement.removeAttribute('data-sd-resizing');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = (e.shiftKey ? 4 : 1) * STEP;
    const by = e.key === 'ArrowRight' ? sign * step : e.key === 'ArrowLeft' ? -sign * step : 0;
    if (by) panel.set(panel.width + by, true);
    else if (e.key === 'Home') panel.set(panel.min, true);
    else if (e.key === 'End') panel.set(panel.max, true);
    else if (e.key === 'Enter') panel.reset();
    else return;
    e.preventDefault();
  };

  return (
    <div
      className={`sd-resize-handle sd-resize-handle--grow-${grow}${className ? ` ${className}` : ''}`}
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-controls={controls}
      aria-valuenow={Math.round(panel.width)}
      aria-valuemin={panel.min}
      aria-valuemax={panel.max}
      tabIndex={0}
      data-resizing={panel.resizing || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onDoubleClick={panel.reset}
      onKeyDown={onKeyDown}
    />
  );
}
