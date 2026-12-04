import { rem } from '../../styles/scale';
import { ICON_BOX } from './IconFrame';

/** The glyph's centre in the design file (Sidebar.svg). */
const CX = 58.58;
const CY = 50.65;
const VIEW_BOX = `${(CX - ICON_BOX / 2).toFixed(3)} ${(CY - ICON_BOX / 2).toFixed(3)} ${ICON_BOX} ${ICON_BOX}`;

export type PanelGlyphProps = {
  /** Which side the panel is on: left is the sidebar toggle as drawn, right is its mirror image. */
  side?: 'left' | 'right';
};

/**
 * A window with a bar down one side: the sidebar toggle, copied from the
 * design file (14.67px). The right panel's toggle is the same glyph mirrored.
 */
export function PanelGlyph({ side = 'left' }: PanelGlyphProps) {
  return (
    <svg
      width={rem(14.67)}
      height={rem(14.67)}
      viewBox={VIEW_BOX}
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
      style={{ overflow: 'visible', transform: side === 'right' ? 'scaleX(-1)' : undefined }}
    >
      <path
        transform="matrix(1.030502,0,0,0.999999,-1.572926,-4.860284)"
        strokeWidth={2.46}
        d="M72.878,49.611L72.878,61.41C72.878,64.666 70.313,67.309 67.153,67.309L49.586,67.309C46.426,67.309 43.861,64.666 43.861,61.41L43.861,49.611C43.861,46.355 46.426,43.711 49.586,43.711L67.153,43.711C70.313,43.711 72.878,46.355 72.878,49.611Z"
      />
      <path transform="matrix(1,0,0,0.999999,0.650037,-4.860284)" strokeWidth={2.5} strokeLinecap="round" d="M50.171,50.432L50.171,60.369" />
    </svg>
  );
}
