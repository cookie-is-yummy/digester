/*
 * The in-app browser's icons: 512 grid, stroked in currentColor. The arrows
 * are the design's back arrow (chat1.svg); reload is a circular arrow in the
 * same weight.
 */
type GlyphProps = { size?: number };

export function BackGlyph({ size = 11 }: GlyphProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth={42} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M244,400L100,256L244,112" />
      <path d="M120,256L412,256" />
    </svg>
  );
}

export function ForwardGlyph({ size = 11 }: GlyphProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth={42} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M268,112L412,256L268,400" />
      <path d="M392,256L100,256" />
    </svg>
  );
}

export function ReloadGlyph({ size = 11 }: GlyphProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth={42} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M400,148L378.88,123.43C343.18,82.24 292.6,64 240,64C134,64 48,150 48,256C48,362 134,448 240,448C320.73,448 391.5,397.6 421.07,320" />
      <path d="M464,68.45L464,220C464,222.209 462.209,224 460,224L308.45,224C306.832,224.001 305.371,223.027 304.75,221.533C304.13,220.039 304.473,218.318 305.62,217.17L457.17,65.62C458.318,64.473 460.039,64.13 461.533,64.75C463.027,65.371 464.001,66.832 464,68.45Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** The right panel: a window with its right part split off. */
export function PanelRightGlyph({ size = 12.5 }: GlyphProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth={40} strokeLinejoin="round" aria-hidden="true">
      <rect x="48" y="80" width="416" height="352" rx="64" />
      <path d="M320,80L320,432" />
    </svg>
  );
}
