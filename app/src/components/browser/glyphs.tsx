import { rem } from '../../styles/scale';

/*
 * The in-app browser's icons: 512 grid, stroked in currentColor. The arrows
 * are the design's back arrow (chat1.svg); reload is a circular arrow in the
 * same weight.
 */
type GlyphProps = { size?: number };

export function BackGlyph({ size = 13 }: GlyphProps) {
  return (
    <svg width={rem(size)} height={rem(size)} viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth={40} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M244,400L100,256L244,112" />
      <path d="M120,256L412,256" />
    </svg>
  );
}

export function ForwardGlyph({ size = 13 }: GlyphProps) {
  return (
    <svg width={rem(size)} height={rem(size)} viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth={40} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M268,112L412,256L268,400" />
      <path d="M392,256L100,256" />
    </svg>
  );
}

export function ReloadGlyph({ size = 13 }: GlyphProps) {
  return (
    <svg width={rem(size)} height={rem(size)} viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth={40} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M400,148L378.88,123.43C343.18,82.24 292.6,64 240,64C134,64 48,150 48,256C48,362 134,448 240,448C320.73,448 391.5,397.6 421.07,320" />
      <path d="M464,68.45L464,220C464,222.209 462.209,224 460,224L308.45,224C306.832,224.001 305.371,223.027 304.75,221.533C304.13,220.039 304.473,218.318 305.62,217.17L457.17,65.62C458.318,64.473 460.039,64.13 461.533,64.75C463.027,65.371 464.001,66.832 464,68.45Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** A tab's close: a small cross. */
export function CloseTabGlyph({ size = 9 }: GlyphProps) {
  return (
    <svg width={rem(size)} height={rem(size)} viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth={56} strokeLinecap="round" aria-hidden="true">
      <path d="M112,112L400,400M400,112L112,400" />
    </svg>
  );
}

/** A new tab: a plus. */
export function NewTabGlyph({ size = 12 }: GlyphProps) {
  return (
    <svg width={rem(size)} height={rem(size)} viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth={40} strokeLinecap="round" aria-hidden="true">
      <path d="M256,96L256,416M96,256L416,256" />
    </svg>
  );
}
