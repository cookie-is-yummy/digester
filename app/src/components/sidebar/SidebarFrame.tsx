import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { panelWidthCss } from '../resize/usePanelWidth';
import './SidebarFrame.css';

export type SidebarFrameProps = {
  /** The sidebar (with an empty top slot: the corner sits over it). */
  sidebar: ReactNode;
  /** Toggle, back and forward: they stay put whether the sidebar is in or out. */
  corner: ReactNode;
  /** Hidden: the sidebar slides away and the page takes its room. */
  collapsed: boolean;
  /** The page beside the sidebar. */
  children: ReactNode;
  className?: string;
  /** Its width in design px, as dragged (resize/usePanelWidth.ts). Default: --sd-sidebar-width. */
  width?: number;
  /** While its edge is dragged: it follows the pointer, and the page with it, without easing. */
  resizing?: boolean;
  /** At its right edge: a ResizeHandle. */
  handle?: ReactNode;
};

/** How long the floating sidebar waits after the pointer leaves before it goes. */
const PEEK_CLOSE_MS = 220;

/**
 * The sidebar beside the page. Hiding it slides it out to the left while the
 * page widens over the same time; its toggle, back and forward stay in the
 * top-left corner (over the chat's top bar, or on their own on the home
 * screen). While it's hidden, pointing at the left edge or at those icons
 * floats it back over the page, with a shadow to its right, without moving
 * anything under it. It goes again once the pointer leaves it, or on Escape.
 * Its right edge can be dragged to widen it (`handle`, `width`).
 */
export function SidebarFrame({ sidebar, corner, collapsed, children, className, width, resizing = false, handle }: SidebarFrameProps) {
  const [peek, setPeek] = useState(false);
  const closeTimer = useRef<number | undefined>(undefined);

  const cancelClose = useCallback(() => window.clearTimeout(closeTimer.current), []);
  const open = useCallback(() => {
    cancelClose();
    if (collapsed) setPeek(true);
  }, [collapsed, cancelClose]);
  const closeSoon = useCallback(() => {
    cancelClose();
    closeTimer.current = window.setTimeout(() => setPeek(false), PEEK_CLOSE_MS);
  }, [cancelClose]);

  // Showing or hiding it for good ends any peek.
  useEffect(() => {
    cancelClose();
    setPeek(false);
  }, [collapsed, cancelClose]);
  useEffect(() => cancelClose, [cancelClose]);

  useEffect(() => {
    if (!peek) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPeek(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [peek]);

  const floating = collapsed && peek;
  return (
    <div
      className={`sd-frame${className ? ` ${className}` : ''}`}
      data-collapsed={collapsed || undefined}
      data-peek={floating || undefined}
      data-resizing={resizing || undefined}
      style={width !== undefined ? ({ '--sd-sidebar-width': panelWidthCss(width) } as CSSProperties) : undefined}
    >
      <div className="sd-frame__nav">
        <div
          className="sd-frame__panel"
          inert={collapsed && !peek}
          onPointerEnter={collapsed ? open : undefined}
          onPointerLeave={collapsed ? closeSoon : undefined}
        >
          {sidebar}
          {handle}
        </div>
      </div>
      {collapsed && !peek && <div className="sd-frame__edge" aria-hidden="true" onPointerEnter={open} />}
      <div
        className="sd-frame__corner"
        onPointerEnter={collapsed ? open : undefined}
        onPointerLeave={collapsed ? closeSoon : undefined}
      >
        {corner}
      </div>
      <div className="sd-frame__main">{children}</div>
    </div>
  );
}
