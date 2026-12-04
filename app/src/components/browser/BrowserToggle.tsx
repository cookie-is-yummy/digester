import { HintButton } from '../tooltip/HintButton';
import { PanelGlyph } from '../icons/PanelGlyph';
import './BrowserToggle.css';

export type BrowserToggleProps = {
  open: boolean;
  onToggle: () => void;
  /** The panel's id, for aria-controls. */
  controls?: string;
};

/**
 * The top bar's right-hand button: the sidebar toggle's mirror image, the
 * same size and as far from the right edge as that is from the left. Tinted
 * while the browser panel is open.
 */
export function BrowserToggle({ open, onToggle, controls }: BrowserToggleProps) {
  return (
    <HintButton
      label={open ? 'Close browser' : 'Open browser'}
      placement="below"
      className="sd-browser-toggle"
      aria-pressed={open}
      aria-controls={controls}
      onClick={onToggle}
    >
      <PanelGlyph side="right" />
    </HintButton>
  );
}
