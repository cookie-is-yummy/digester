import type { ReactNode } from 'react';
import { chromeRem } from '../../styles/scale';

/* The Plugins page's glyphs, on a 24 grid with round ends, as the Rules page's. */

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

/** The verified badge: a rosette with a tick (after lucide's badge-check, ISC). */
export function VerifiedGlyph() {
  return (
    <Glyph size={12.5} stroke={1.7}>
      <path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z" />
      <path d="m9 12 2 2 4-4" />
    </Glyph>
  );
}

export function MoreDotsGlyph() {
  return (
    <svg style={{ width: chromeRem(13), height: chromeRem(13) }} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="5" cy="12" r="1.75" />
      <circle cx="12" cy="12" r="1.75" />
      <circle cx="19" cy="12" r="1.75" />
    </svg>
  );
}

export function AddGlyph() {
  return (
    <Glyph size={13} stroke={1.9}>
      <path d="M12 5v14M5 12h14" />
    </Glyph>
  );
}

export function AddedGlyph() {
  return (
    <Glyph size={13} stroke={1.9}>
      <path d="m5.5 12.5 4.2 4.2 8.8-9.4" />
    </Glyph>
  );
}
