import { ICON_BOX } from '../icons/IconFrame';
import './SidebarTopBar.css';

export type SidebarTopBarProps = {
  onToggleSidebar?: () => void;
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
export function SidebarTopBar({ onToggleSidebar, onBack, onForward, canGoBack = true, canGoForward = false }: SidebarTopBarProps) {
  return (
    <div className="sd-top-bar">
      <button type="button" className="sd-top-bar__button" aria-label="Hide sidebar" title="Hide sidebar" onClick={onToggleSidebar}>
        <svg width="14.67" height="14.67" viewBox={box(58.58, ROW_Y)} fill="none" stroke="currentColor" aria-hidden="true" style={{ overflow: 'visible' }}>
          <path
            transform="matrix(1.030502,0,0,0.999999,-1.572926,-4.860284)"
            strokeWidth={2.46}
            d="M72.878,49.611L72.878,61.41C72.878,64.666 70.313,67.309 67.153,67.309L49.586,67.309C46.426,67.309 43.861,64.666 43.861,61.41L43.861,49.611C43.861,46.355 46.426,43.711 49.586,43.711L67.153,43.711C70.313,43.711 72.878,46.355 72.878,49.611Z"
          />
          <path transform="matrix(1,0,0,0.999999,0.650037,-4.860284)" strokeWidth={2.5} strokeLinecap="round" d="M50.171,50.432L50.171,60.369" />
        </svg>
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
    <svg width="14.67" height="14.67" viewBox={viewBox} fill="none" stroke="currentColor" aria-hidden="true" style={{ overflow: 'visible' }}>
      <path transform={transform} strokeWidth={48} strokeLinecap="round" strokeLinejoin="round" d="M328,112L184,256L328,400" />
    </svg>
  );
}
