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

export function ArrowRightGlyph() {
  return (
    <Glyph size={13} stroke={1.8}>
      <path d="M5 12h14M13.5 6.5 19 12l-5.5 5.5" />
    </Glyph>
  );
}

export function ArrowLeftGlyph() {
  return (
    <Glyph size={13} stroke={1.8}>
      <path d="M19 12H5M10.5 6.5 5 12l5.5 5.5" />
    </Glyph>
  );
}

/* A category's icon, by name: 15px, as the Rules toolbar's. */
const CAT = 16;
const CAT_STROKE = 1.55;

export const CATEGORY_GLYPHS: Record<string, () => ReactNode> = {
  'short-video': () => (
    <Glyph size={CAT} stroke={CAT_STROKE}>
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.6" />
      <path d="M10.6 9.4v5.2l4.2-2.6z" />
    </Glyph>
  ),
  video: () => (
    <Glyph size={CAT} stroke={CAT_STROKE}>
      <rect x="2.5" y="5" width="19" height="14" rx="3" />
      <path d="M10 9.4v5.2l4.3-2.6z" />
    </Glyph>
  ),
  image: () => (
    <Glyph size={CAT} stroke={CAT_STROKE}>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <circle cx="9" cy="9" r="1.8" />
      <path d="m21 15-4.5-4.5L6 21" />
    </Glyph>
  ),
  article: () => (
    <Glyph size={CAT} stroke={CAT_STROKE}>
      <rect x="4" y="3" width="16" height="18" rx="2.5" />
      <path d="M8 8h8M8 12h8M8 16h5" />
    </Glyph>
  ),
  mic: () => (
    <Glyph size={CAT} stroke={CAT_STROKE}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
    </Glyph>
  ),
  users: () => (
    <Glyph size={CAT} stroke={CAT_STROKE}>
      <circle cx="9" cy="8" r="3.3" />
      <path d="M3 19.5c.6-3.3 3-5.2 6-5.2s5.4 1.9 6 5.2" />
      <path d="M15.6 4.9a3.3 3.3 0 0 1 0 6.2M17.4 14.6c1.9.6 3.2 2.3 3.6 4.9" />
    </Glyph>
  ),
  chat: () => (
    <Glyph size={CAT} stroke={CAT_STROKE}>
      <path d="M20.5 11.5a8.5 8.5 0 0 1-12.2 7.7L3.5 20.5l1.4-4.5a8.5 8.5 0 1 1 15.6-4.5z" />
    </Glyph>
  ),
  calendar: () => (
    <Glyph size={CAT} stroke={CAT_STROKE}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 10h17M8.5 3v4M15.5 3v4" />
    </Glyph>
  ),
  mail: () => (
    <Glyph size={CAT} stroke={CAT_STROKE}>
      <rect x="3" y="5.5" width="18" height="13" rx="2.5" />
      <path d="m4 7.5 8 5.5 8-5.5" />
    </Glyph>
  ),
  note: () => (
    <Glyph size={CAT} stroke={CAT_STROKE}>
      <path d="M14.5 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7.5z" />
      <path d="M14.5 3v4.5H19M9 13h6M9 17h4" />
    </Glyph>
  ),
  tasks: () => (
    <Glyph size={CAT} stroke={CAT_STROKE}>
      <path d="m3.5 6.5 1.8 1.8 3.2-3.3M3.5 15.5l1.8 1.8 3.2-3.3M12 7h8.5M12 16h8.5" />
    </Glyph>
  ),
  folder: () => (
    <Glyph size={CAT} stroke={CAT_STROKE}>
      <path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />
    </Glyph>
  ),
  bookmark: () => (
    <Glyph size={CAT} stroke={CAT_STROKE}>
      <path d="M7 3.5h10a1 1 0 0 1 1 1v16l-6-4-6 4v-16a1 1 0 0 1 1-1z" />
    </Glyph>
  ),
  boards: () => (
    <Glyph size={CAT} stroke={CAT_STROKE}>
      <rect x="3.5" y="3.5" width="7" height="9" rx="1.6" />
      <rect x="13.5" y="3.5" width="7" height="5" rx="1.6" />
      <rect x="3.5" y="15.5" width="7" height="5" rx="1.6" />
      <rect x="13.5" y="11.5" width="7" height="9" rx="1.6" />
    </Glyph>
  ),
  palette: () => (
    <Glyph size={CAT} stroke={CAT_STROKE}>
      <path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.7-1.7H17a4 4 0 0 0 4-4C21 6.8 17 3 12 3z" />
      <circle cx="7.5" cy="11.5" r="1" />
      <circle cx="10" cy="7.3" r="1" />
      <circle cx="14.8" cy="7.5" r="1" />
    </Glyph>
  ),
  music: () => (
    <Glyph size={CAT} stroke={CAT_STROKE}>
      <path d="M9 18V5.5l11-2v12" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="17.5" cy="15.5" r="2.5" />
    </Glyph>
  ),
  cap: () => (
    <Glyph size={CAT} stroke={CAT_STROKE}>
      <path d="M2.5 9.5 12 5l9.5 4.5L12 14z" />
      <path d="M6.5 11.6V16c1.5 1.4 3.5 2.2 5.5 2.2s4-.8 5.5-2.2v-4.4M21.5 9.5v5" />
    </Glyph>
  ),
  briefcase: () => (
    <Glyph size={CAT} stroke={CAT_STROKE}>
      <rect x="3" y="7" width="18" height="13" rx="2.5" />
      <path d="M8.5 7V5.5a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2V7M3 12.5h18" />
    </Glyph>
  ),
  cooking: () => (
    <Glyph size={CAT} stroke={CAT_STROKE}>
      <path d="M7 3v6.5a2 2 0 0 0 4 0V3M9 11.5V21M17.5 21V3c-2 1.5-3.2 4-3.2 7v3h3.2" />
    </Glyph>
  ),
  heart: () => (
    <Glyph size={CAT} stroke={CAT_STROKE}>
      <path d="M12 20s-7.8-4.6-7.8-10.2A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 7.8 2.8C19.8 15.4 12 20 12 20z" />
    </Glyph>
  ),
  globe: () => (
    <Glyph size={CAT} stroke={CAT_STROKE}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
    </Glyph>
  ),
  code: () => (
    <Glyph size={CAT} stroke={CAT_STROKE}>
      <path d="m8.5 7-5 5 5 5M15.5 7l5 5-5 5M13.5 4.5l-3 15" />
    </Glyph>
  ),
  newspaper: () => (
    <Glyph size={CAT} stroke={CAT_STROKE}>
      <path d="M5 4.5h11a1 1 0 0 1 1 1V18a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2V5.5a1 1 0 0 1 1-1z" />
      <path d="M17 9h2.5a.5.5 0 0 1 .5.5V18a2 2 0 0 1-2 2M7.5 8.5h6M7.5 12h6M7.5 15.5h4" />
    </Glyph>
  ),
  tag: () => (
    <Glyph size={CAT} stroke={CAT_STROKE}>
      <path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3-8.7 8.7z" />
      <circle cx="8" cy="8" r="1.3" />
    </Glyph>
  ),
};

/** A category's icon; an unknown name shows a tag. */
export function CategoryGlyph({ icon }: { icon: string }) {
  return <>{(CATEGORY_GLYPHS[icon] ?? CATEGORY_GLYPHS.tag)()}</>;
}

/* The Add menu's icons: 15px. */
const ITEM = 15;
const ITEM_STROKE = 1.6;

export function UploadGlyph() {
  return (
    <Glyph size={ITEM} stroke={ITEM_STROKE}>
      <path d="M12 15.5V4M7 8.5 12 3.5l5 5M4.5 15v3.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V15" />
    </Glyph>
  );
}

export function LinkGlyph() {
  return (
    <Glyph size={ITEM} stroke={ITEM_STROKE}>
      <path d="M10 14a4.5 4.5 0 0 0 6.4.4l2.8-2.8a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2" />
      <path d="M14 10a4.5 4.5 0 0 0-6.4-.4l-2.8 2.8a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2" />
    </Glyph>
  );
}

export function GlobeGlyph() {
  return (
    <Glyph size={ITEM} stroke={ITEM_STROKE}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
    </Glyph>
  );
}

/** The toolbar's search bar: 14px. */
export function SearchGlyph() {
  return (
    <Glyph size={14} stroke={1.9}>
      <circle cx="10.5" cy="10.5" r="7" />
      <path d="M15.6 15.6 21 21" />
    </Glyph>
  );
}

/* ── A plugin's own page ────────────────────────────────────────────────── */

/** A dropdown's or a heading's chevron: 11px. Turned by its button's CSS when open. */
export function ChevronDownGlyph({ size = 11 }: { size?: number }) {
  return (
    <Glyph size={size} stroke={2}>
      <path d="m6 9 6 6 6-6" />
    </Glyph>
  );
}

/** A row that opens: 11px. */
export function ChevronRightGlyph() {
  return (
    <Glyph size={11} stroke={2}>
      <path d="m9 6 6 6-6 6" />
    </Glyph>
  );
}

/** A link that leaves the app: 10px. */
export function ExternalGlyph() {
  return (
    <Glyph size={10} stroke={2.1}>
      <path d="M7 17 17 7M8.5 7H17v8.5" />
    </Glyph>
  );
}

/** "What does verified mean?": 13px. */
export function InfoGlyph() {
  return (
    <Glyph size={13} stroke={1.7}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.5M12 7.6h.01" />
    </Glyph>
  );
}

/** A small tick before "Added", "Connected": 11px. */
export function SmallTickGlyph() {
  return (
    <Glyph size={11} stroke={2.2}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </Glyph>
  );
}

/** Needs the person: a warning triangle, 12px. */
export function AlertGlyph() {
  return (
    <Glyph size={12} stroke={2}>
      <path d="M10.3 4.1 2.6 17.6A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-2.9L13.7 4.1a2 2 0 0 0-3.4 0zM12 9.5v4M12 17h.01" />
    </Glyph>
  );
}

/** A connection step's mark: done (a filled tick), needs the person (a filled "!"), or not yet (a dashed ring). 17px. */
export function StepGlyph({ status }: { status: 'done' | 'warning' | 'pending' }) {
  const size = { width: chromeRem(17), height: chromeRem(17) };
  if (status === 'pending') {
    return (
      <svg style={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeDasharray="2.6 2.6" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
      </svg>
    );
  }
  return (
    <svg style={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="currentColor" />
      {status === 'done' ? (
        <path d="m7.5 12.3 3 3 6-6.3" fill="none" stroke="#fff" strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M12 7v6M12 16.8h.01" fill="none" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" />
      )}
    </svg>
  );
}

/** When an action may run, by id: a ringed tick (always), a hand (asks first), a barred ring (never). 13px. */
export const ACTION_PERMISSION_GLYPHS: Record<string, () => ReactNode> = {
  allow: () => (
    <Glyph size={13} stroke={1.7}>
      <circle cx="12" cy="12" r="9" />
      <path d="m8.3 12.3 2.6 2.6 4.9-5.2" />
    </Glyph>
  ),
  ask: () => (
    <Glyph size={13} stroke={1.7}>
      <path d="M18 11V6a2 2 0 0 0-4 0v5M14 10V4a2 2 0 0 0-4 0v6M10 10.5V6a2 2 0 0 0-4 0v8" />
      <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
    </Glyph>
  ),
  blocked: () => (
    <Glyph size={13} stroke={1.7}>
      <circle cx="12" cy="12" r="9" />
      <path d="m5.7 5.7 12.6 12.6" />
    </Glyph>
  ),
};

export function ActionPermissionGlyph({ id }: { id: string }) {
  return <>{(ACTION_PERMISSION_GLYPHS[id] ?? ACTION_PERMISSION_GLYPHS.ask)()}</>;
}

/** Read it again: a circling arrow (after lucide's rotate-cw, ISC). */
export function RefreshGlyph() {
  return (
    <Glyph size={12} stroke={1.9}>
      <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
    </Glyph>
  );
}
