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

export function EyeToolGlyph() {
  return (
    <Glyph size={TOOL} stroke={TOOL_STROKE}>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="2.8" />
    </Glyph>
  );
}

export function SlidersToolGlyph() {
  return (
    <Glyph size={TOOL} stroke={TOOL_STROKE}>
      <path d="M3.5 7h9M19.5 7h1M3.5 17h2M11.5 17h9" />
      <circle cx="16" cy="7" r="2.6" />
      <circle cx="8.5" cy="17" r="2.6" />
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

/* ---------- A rule's page ---------- */

/** "Run now": a filled triangle, 9px. */
export function PlayGlyph() {
  return (
    <svg style={{ width: chromeRem(9), height: chromeRem(9) }} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 4.6v14.8a1.2 1.2 0 0 0 1.8 1l12-7.4a1.2 1.2 0 0 0 0-2L8.8 3.6A1.2 1.2 0 0 0 7 4.6z" fill="currentColor" />
    </svg>
  );
}

/** A failed run's badge: 10px. */
export function WarningGlyph() {
  return (
    <Glyph size={10} stroke={2.4}>
      <path d="M10.3 4.1 2.6 17.6A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-2.9L13.7 4.1a2 2 0 0 0-3.4 0zM12 9.5v4M12 17h.01" />
    </Glyph>
  );
}

/** Beside "Always allowed": 11px. */
export function TickGlyph() {
  return (
    <Glyph size={11} stroke={2.4}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </Glyph>
  );
}

/** Removing an allowed action: 13px. */
export function TrashGlyph() {
  return (
    <Glyph size={13} stroke={1.9}>
      <path d="M4.5 6.5h15M9.5 6.5V4.8c0-.7.6-1.3 1.3-1.3h2.4c.7 0 1.3.6 1.3 1.3v1.7M6.5 6.5l.9 12.3c.1 1 .9 1.7 1.9 1.7h5.4c1 0 1.8-.7 1.9-1.7l.9-12.3M10 10.5v6M14 10.5v6" />
    </Glyph>
  );
}

/** A link that leaves for another page: 10px. */
export function ArrowOutGlyph() {
  return (
    <Glyph size={10} stroke={2.4}>
      <path d="M8 16 16 8M9.5 8H16v6.5" />
    </Glyph>
  );
}

/** The editor's close button: 12px. */
export function DialogCloseGlyph() {
  return (
    <Glyph size={12} stroke={2.2}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Glyph>
  );
}

/** The auto mode note: 13px. */
export function InfoGlyph() {
  return (
    <Glyph size={13} stroke={1.9}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5M12 8h.01" />
    </Glyph>
  );
}

/* Tiles in the side column (project, permission, integrations): 13px. */
const SIDE = 13;
const SIDE_STROKE = 1.8;

export function ProjectGlyph() {
  return (
    <Glyph size={SIDE} stroke={SIDE_STROKE}>
      <path d="M3.5 7.5c0-1.1.9-2 2-2h3.8l2 2.2h7.2c1.1 0 2 .9 2 2v7.8c0 1.1-.9 2-2 2h-13c-1.1 0-2-.9-2-2z" />
    </Glyph>
  );
}

/** How much it may do without asking: a hand (asks first) or fast-forward (auto). */
export const PERMISSION_GLYPHS: Record<string, () => ReactNode> = {
  manual: () => (
    <Glyph size={SIDE} stroke={SIDE_STROKE}>
      <path d="M8 12.5V6.2a1.4 1.4 0 0 1 2.8 0v5M10.8 11V4.9a1.4 1.4 0 0 1 2.8 0V11M13.6 11V6.2a1.4 1.4 0 0 1 2.8 0v5.3M16.4 10.2a1.4 1.4 0 0 1 2.8 0v4.3a6.5 6.5 0 0 1-6.5 6.5h-.9a6 6 0 0 1-4.6-2.2L4.6 15.6a1.4 1.4 0 0 1 2.1-1.9L8 15" />
    </Glyph>
  ),
  auto: () => (
    <Glyph size={SIDE} stroke={SIDE_STROKE}>
      <path d="M3.5 6.5v11l7.5-5.5zM12.5 6.5v11l7.5-5.5z" />
    </Glyph>
  ),
};

export function PermissionGlyph({ mode }: { mode: string }) {
  return <>{(PERMISSION_GLYPHS[mode] ?? PERMISSION_GLYPHS.manual)()}</>;
}

/** Each integration's glyph, by id; an unknown one gets a plain plug. */
export const INTEGRATION_GLYPHS: Record<string, () => ReactNode> = {
  email: () => (
    <Glyph size={SIDE} stroke={SIDE_STROKE}>
      <rect x="3" y="5.5" width="18" height="13" rx="2.5" />
      <path d="m4 7.5 8 5.5 8-5.5" />
    </Glyph>
  ),
  google_calendar: () => (
    <Glyph size={SIDE} stroke={SIDE_STROKE}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 10h17M8.5 3v4M15.5 3v4" />
    </Glyph>
  ),
  boards: () => (
    <Glyph size={SIDE} stroke={SIDE_STROKE}>
      <rect x="3.5" y="3.5" width="7" height="9" rx="1.6" />
      <rect x="13.5" y="3.5" width="7" height="5" rx="1.6" />
      <rect x="3.5" y="15.5" width="7" height="5" rx="1.6" />
      <rect x="13.5" y="11.5" width="7" height="9" rx="1.6" />
    </Glyph>
  ),
  context: () => (
    <Glyph size={SIDE} stroke={SIDE_STROKE}>
      <circle cx="12" cy="8" r="3.8" />
      <path d="M4.5 20c.8-3.6 3.8-5.8 7.5-5.8s6.7 2.2 7.5 5.8" />
    </Glyph>
  ),
  documents: () => (
    <Glyph size={SIDE} stroke={SIDE_STROKE}>
      <path d="M6.5 3.5h7l4.5 4.5v10.5c0 1.1-.9 2-2 2h-9.5c-1.1 0-2-.9-2-2v-13c0-1.1.9-2 2-2z" />
      <path d="M13.5 3.5V8H18M8.5 12.5h7M8.5 16h5" />
    </Glyph>
  ),
  plug: () => (
    <Glyph size={SIDE} stroke={SIDE_STROKE}>
      <path d="M9 3.5V8M15 3.5V8M6.5 8h11v3.5a5.5 5.5 0 0 1-11 0zM12 17v3.5" />
    </Glyph>
  ),
};

export function IntegrationGlyph({ id }: { id: string }) {
  return <>{(INTEGRATION_GLYPHS[id] ?? INTEGRATION_GLYPHS.plug)()}</>;
}
