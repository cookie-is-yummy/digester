import { HintButton } from '../tooltip/HintButton';
import { PanelRightGlyph } from './glyphs';
import './BrowserToggle.css';

export type BrowserToggleProps = {
  open: boolean;
  onToggle: () => void;
  /** The panel's id, for aria-controls. */
  controls?: string;
};

/**
 * The top bar's right-hand button (chat2.svg): 23.92px, tinted while the
 * browser panel is open, the soft hover tint otherwise.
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
      <PanelRightGlyph />
    </HintButton>
  );
}
