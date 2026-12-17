import { ICON_BOX } from '../icons/IconFrame';
import { PanelGlyph } from '../icons/PanelGlyph';
import './SidebarTopBar.css';
import { rem } from '../../styles/scale';

export type SidebarTopBarProps = {
  onToggleSidebar?: () => void;
  /** Whether the sidebar is showing: the toggle reads "Hide sidebar" or "Show sidebar". */
  sidebarOpen?: boolean;
  onBack?: () => void;
  onForward?: () => void;
  /** Back and forward are dimmed and disabled when there's nowhere to go. */
  canGoBack?: boolean;
  canGoForward?: boolean;
};

/** viewBox of the given size (design units) centred on a point in the design file. */
function box(cx: number, cy: number): string {
  return `${(cx - ICON_BOX / 2).toFixed(3)} ${(cy - ICON_BOX / 2).toFixed(3)} ${ICON_BOX} ${ICON_BOX}`;
}
const ROW_Y = 50.65; // the icons' vertical centre in the design

/**
 * The bar fixed at the top of the sidebar: show/hide sidebar, back and
 * forward. Icons are copied from the design file.
 */
export function SidebarTopBar({ onToggleSidebar, sidebarOpen = true, onBack, onForward, canGoBack = true, canGoForward = false }: SidebarTopBarProps) {
  return (
    <div className="sd-top-bar">
      <button
        type="button"
        className="sd-top-bar__button"
        aria-label={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
        title={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
        aria-expanded={sidebarOpen}
        onClick={onToggleSidebar}
      >
        <PanelGlyph />
      </button>
      <button
        type="button"
        className="sd-top-bar__button sd-top-bar__back"
        aria-label="Back"
        title="Back"
        onClick={onBack}
        disabled={!canGoBack}
      >
        <Chevron viewBox={box(129.62, ROW_Y)} transform="matrix(0.059025,0,0,0.059025,114.50944,35.539351)" />
      </button>
      <button
        type="button"
        className="sd-top-bar__button sd-top-bar__forward"
        aria-label="Forward"
        title="Forward"
        onClick={onForward}
        disabled={!canGoForward}
      >
        <Chevron viewBox={box(180.74, ROW_Y)} transform="matrix(-0.059025,0,0,0.059025,195.851878,35.539351)" />
      </button>
    </div>
  );
}

function Chevron({ viewBox, transform }: { viewBox: string; transform: string }) {
  return (
    <svg width={rem(14.67)} height={rem(14.67)} viewBox={viewBox} fill="none" stroke="currentColor" aria-hidden="true" style={{ overflow: 'visible' }}>
      <path transform={transform} strokeWidth={48} strokeLinecap="round" strokeLinejoin="round" d="M328,112L184,256L328,400" />
    </svg>
  );
}

/** Keeps the top bar's room in the sidebar while the bar itself sits in SidebarFrame's corner. */
export function SidebarTopBarSpace() {
  return <div className="sd-top-bar" aria-hidden="true" />;
}
