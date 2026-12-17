import { rem } from '../../styles/scale';

/** Return (↵): Enter opens the highlighted row. Drawn on a 16-unit grid, as the sidebar's glyphs. */
export function ReturnGlyph({ size = 12 }: { size?: number }) {
  return (
    <svg width={rem(size)} height={rem(size)} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M13 3.5v4.2a2 2 0 0 1-2 2H3.5" />
      <path d="M6.2 6.8 3.4 9.7l2.8 2.9" />
    </svg>
  );
}
