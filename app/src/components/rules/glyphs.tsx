import type { ReactNode } from 'react';
import { chromeRem } from '../../styles/scale';

/*
 * Glyphs for the Rules page, drawn on a 24 grid with round ends, to sit with
 * the toolbar's icons in rules.svg (about 15px, 1.25px strokes).
 */

function Glyph({ size, stroke, children }: { size: number; stroke: number; children: ReactNode }) {
  return (
    <svg
      style={{ width: chromeRem(size), height: chromeRem(size) }}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

/* Toolbar: 15px, as drawn. */
const TOOL = 15;
const TOOL_STROKE = 2;

export function SearchToolGlyph() {
  return (
    <Glyph size={TOOL} stroke={TOOL_STROKE}>
      <circle cx="10.5" cy="10.5" r="7" />
      <path d="M15.6 15.6 21 21" />
    </Glyph>
  );
}

export function FilterToolGlyph() {
  return (
    <Glyph size={TOOL} stroke={TOOL_STROKE}>
      <path d="M3 5.5h18M6.5 12h11M10 18.5h4" />
    </Glyph>
  );
}

export function SortToolGlyph() {
  return (
    <Glyph size={TOOL} stroke={TOOL_STROKE}>
      <path d="M8 20V4M3.5 8.5 8 4l4.5 4.5M16 4v16M11.5 15.5 16 20l4.5-4.5" />
    </Glyph>
  );
}

/* A template's trigger line: 10px. */
export function ClockGlyph() {
  return (
    <Glyph size={10} stroke={2.2}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5V12l3 2" />
    </Glyph>
  );
}

export function BoltGlyph() {
  return (
    <Glyph size={10} stroke={2.2}>
      <path d="M13 2.5 4.5 13.5H12l-1 8 8.5-11H12z" />
    </Glyph>
  );
}

/* Template tiles: 15px. */
const TILE = 15;
const TILE_STROKE = 1.7;

/** The glyph for each template icon; an unknown one gets the sparkle. */
export const TEMPLATE_GLYPHS: Record<string, () => ReactNode> = {
  sparkle: () => (
    <Glyph size={TILE} stroke={TILE_STROKE}>
      <path d="M12 3.5Q13 11 20.5 12 13 13 12 20.5 11 13 3.5 12 11 11 12 3.5z" />
    </Glyph>
  ),
  target: () => (
    <Glyph size={TILE} stroke={TILE_STROKE}>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="0.6" fill="currentColor" />
    </Glyph>
  ),
  shuffle: () => (
    <Glyph size={TILE} stroke={TILE_STROKE}>
      <path d="M3.5 7H7c2.2 0 3.4 1.2 4.6 3l1.8 2.9c1.2 1.9 2.4 4.1 4.6 4.1h2.5M17.5 14.5 20 17l-2.5 2.5M3.5 17H7c1.6 0 2.6-.7 3.5-1.8M13.5 8.8c.9-1.1 1.9-1.8 3.5-1.8h3M17.5 4.5 20 7l-2.5 2.5" />
    </Glyph>
  ),
  mail: () => (
    <Glyph size={TILE} stroke={TILE_STROKE}>
      <rect x="3" y="5.5" width="18" height="13" rx="2.5" />
      <path d="m4 7.5 8 5.5 8-5.5" />
    </Glyph>
  ),
  calendar: () => (
    <Glyph size={TILE} stroke={TILE_STROKE}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 10h17M8.5 3v4M15.5 3v4" />
    </Glyph>
  ),
  digest: () => (
    <Glyph size={TILE} stroke={TILE_STROKE}>
      <rect x="5" y="3.5" width="14" height="17" rx="2.5" />
      <path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4" />
    </Glyph>
  ),
  bell: () => (
    <Glyph size={TILE} stroke={TILE_STROKE}>
      <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5a2.2 2.2 0 0 0 4 0" />
    </Glyph>
  ),
  trend: () => (
    <Glyph size={TILE} stroke={TILE_STROKE}>
      <path d="m3.5 16.5 5.5-5.5 4 4 7-7.5M15 7.5h5v5" />
    </Glyph>
  ),
};

export function TemplateGlyph({ icon }: { icon: string }) {
  const draw = TEMPLATE_GLYPHS[icon] ?? TEMPLATE_GLYPHS.sparkle;
  return <>{draw()}</>;
}

/** The search bar's clear button: 9px. */
export function CloseGlyph() {
  return (
    <Glyph size={9.5} stroke={2.6}>
      <path d="M5 5l14 14M19 5 5 19" />
    </Glyph>
  );
}
