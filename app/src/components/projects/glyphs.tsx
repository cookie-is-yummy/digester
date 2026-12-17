import type { ProjectSideIcon, ProjectTemplateArt } from './types';
import './glyphs.css';

/*
 * The Projects pages' icons, drawn on a 16-unit grid with 1.2-unit strokes
 * like the rest of the app's glyphs, and the template cards' line drawings.
 * Sizes are set in CSS.
 */

const svg = {
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  focusable: false,
} as const;

/** A pushpin, leaning right. Its body fills in while the project is pinned (a fade, glyphs.css). */
export function PinGlyph({ filled = false }: { filled?: boolean }) {
  return (
    <svg {...svg} className="sd-pin-glyph" data-filled={filled || undefined}>
      <g transform="rotate(40 8 8)">
        <path className="sd-pin-glyph__body" d="M6.2 2.6v3.6L4.1 9h7.8L9.8 6.2V2.6Z" fill="currentColor" />
        <path d="M5.2 2.6h5.6M8 9v4.6" />
      </g>
    </svg>
  );
}

/** A speech bubble: the prompt box makes a chat. */
export function ChatModeGlyph() {
  return (
    <svg {...svg}>
      <path d="M3 4.6A1.6 1.6 0 0 1 4.6 3h6.8A1.6 1.6 0 0 1 13 4.6v4.6a1.6 1.6 0 0 1-1.6 1.6H7.2L4.6 13v-2.2A1.6 1.6 0 0 1 3 9.2Z" />
    </svg>
  );
}

/** Stacked cards: the prompt box starts a scroll session. */
export function ScrollModeGlyph() {
  return (
    <svg {...svg}>
      <rect x="4" y="4.6" width="8" height="8.8" rx="1.6" />
      <path d="M5.6 2.6h4.8" />
    </svg>
  );
}

const SIDE: Record<ProjectSideIcon, () => React.JSX.Element> = {
  // A note with its corner folded.
  instructions: () => (
    <svg {...svg}>
      <path d="M3 4.6A1.6 1.6 0 0 1 4.6 3h6.8A1.6 1.6 0 0 1 13 4.6v4.2L8.8 13H4.6A1.6 1.6 0 0 1 3 11.4Z" />
      <path d="M13 8.8h-2.6a1.6 1.6 0 0 0-1.6 1.6V13" />
    </svg>
  ),
  // Two pages, one over the other.
  context: () => (
    <svg {...svg}>
      <path d="M6.4 3.6A1.6 1.6 0 0 1 8 2h3.4A1.6 1.6 0 0 1 13 3.6v5.8a1.6 1.6 0 0 1-1.6 1.6" />
      <rect x="3" y="5" width="7" height="9" rx="1.6" />
    </svg>
  ),
  // Two halves of a brain.
  memory: () => (
    <svg {...svg}>
      <path d="M8 3.3c-1-.8-2.7-.6-3.2.6-1.2.1-1.9 1.3-1.5 2.4-.8.7-.8 2.1 0 2.8-.3 1.3.6 2.6 1.9 2.5.4 1.1 1.8 1.6 2.8 1.2Z" />
      <path d="M8 3.3c1-.8 2.7-.6 3.2.6 1.2.1 1.9 1.3 1.5 2.4.8.7.8 2.1 0 2.8.3 1.3-.6 2.6-1.9 2.5-.4 1.1-1.8 1.6-2.8 1.2" />
      <path d="M5.4 6.6c.8 0 1.5.5 1.7 1.3M10.6 6.6c-.8 0-1.5.5-1.7 1.3" />
    </svg>
  ),
  // A clock: what runs on its own.
  rules: () => (
    <svg {...svg}>
      <circle cx="8" cy="8" r="5.4" />
      <path d="M8 5.2V8l1.9 1.3" />
    </svg>
  ),
};

export function SideGlyph({ icon }: { icon: ProjectSideIcon }) {
  const Glyph = SIDE[icon];
  return <Glyph />;
}

const art = {
  viewBox: '0 0 40 40',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.1,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  focusable: false,
} as const;

const ART: Record<ProjectTemplateArt, () => React.JSX.Element> = {
  // A suitcase with a tag and two stickers.
  trip: () => (
    <svg {...art}>
      <rect x="7" y="13" width="26" height="19" rx="3" />
      <path d="M15 13v-3a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v3M12 13v19M28 13v19" />
      <circle cx="20" cy="21" r="2.6" fill="var(--sd-chip)" />
      <path d="M18.6 22.6l2.8-3.2M31 9.5l3 3M33 7.5l-1.6 3.8" />
    </svg>
  ),
  // A pot on the boil.
  cooking: () => (
    <svg {...art}>
      <path d="M8 18h24v9a5 5 0 0 1-5 5H13a5 5 0 0 1-5-5Z" />
      <path d="M5 18h30M17 18v-2a3 3 0 0 1 6 0v2" />
      <path d="M14 11c-1-1.3 1-2.2 0-3.6M20 10c-1-1.3 1-2.2 0-3.6M26 11c-1-1.3 1-2.2 0-3.6" />
      <path d="M13 24h14" strokeDasharray="1 2.6" />
    </svg>
  ),
  // An open book with a bookmark.
  learning: () => (
    <svg {...art}>
      <path d="M20 12c-3.6-2.3-8.6-2.6-13-1.2v19c4.4-1.4 9.4-1.1 13 1.2 3.6-2.3 8.6-2.6 13-1.2v-19c-4.4-1.4-9.4-1.1-13 1.2Z" />
      <path d="M20 12v19M10.5 16c2.2-.5 4.6-.3 6.5.6M10.5 20.5c2.2-.5 4.6-.3 6.5.6M23 16.6c1.9-.9 4.3-1.1 6.5-.6" />
      <path d="M25 11.2V7l1.8 1.4L28.6 7v4" />
    </svg>
  ),
};

export function TemplateArt({ art: kind }: { art: ProjectTemplateArt }) {
  const Art = ART[kind];
  return <Art />;
}

/* ---------- Setting a project up ---------- */

/** "+": add context. */
export function PlusGlyph() {
  return (
    <svg {...svg}>
      <path d="M8 3.4v9.2M3.4 8h9.2" />
    </svg>
  );
}

/** A circled "i": what a question is for. */
export function InfoGlyph() {
  return (
    <svg {...svg}>
      <circle cx="8" cy="8" r="5.6" />
      <path d="M8 7.4v3.4M8 5.2h.01" />
    </svg>
  );
}

/** A padlock: only you see it. */
export function LockGlyph() {
  return (
    <svg {...svg}>
      <rect x="3.6" y="7" width="8.8" height="6.2" rx="1.4" />
      <path d="M5.6 7V5.4a2.4 2.4 0 0 1 4.8 0V7" />
    </svg>
  );
}

/** A page with its corner folded: an attached file. */
export function FileGlyph() {
  return (
    <svg {...svg}>
      <path d="M9 2.6H5.2a1.4 1.4 0 0 0-1.4 1.4v8a1.4 1.4 0 0 0 1.4 1.4h5.6a1.4 1.4 0 0 0 1.4-1.4V5.8Z" />
      <path d="M9 2.6v3.2h3.2" />
    </svg>
  );
}

/** "×": take a file away. */
export function RemoveGlyph() {
  return (
    <svg {...svg}>
      <path d="M4.8 4.8l6.4 6.4M11.2 4.8l-6.4 6.4" />
    </svg>
  );
}

/** The drop zone's drawing: three pages fanned out, the middle one lined. */
export function DocumentsArt() {
  return (
    <svg {...art} viewBox="0 0 64 44" className="sd-documents-art">
      <g transform="rotate(-12 18 26)">
        <rect x="8" y="10" width="20" height="26" rx="2.6" fill="var(--sd-surface)" />
      </g>
      <g transform="rotate(12 46 26)">
        <rect x="36" y="10" width="20" height="26" rx="2.6" fill="var(--sd-surface)" />
      </g>
      <path d="M24 7.5h11.5l5 5V36a2.5 2.5 0 0 1-2.5 2.5H24a2.5 2.5 0 0 1-2.5-2.5V10a2.5 2.5 0 0 1 2.5-2.5Z" fill="var(--sd-surface)" />
      <path d="M35.5 7.5v5h5M25.5 18h11M25.5 22.5h11M25.5 27h7" />
    </svg>
  );
}

/* ---------- Context, memory and scheduled ---------- */

/** A paperclip: upload from this device. */
export function ClipGlyph() {
  return (
    <svg {...svg}>
      <path d="M12.4 7.6 7.7 12.3a3 3 0 0 1-4.2-4.2l5-5a2 2 0 0 1 2.8 2.8l-5 5a1 1 0 0 1-1.4-1.4l4.6-4.6" />
    </svg>
  );
}

/** A text cursor in a box: paste text. */
export function TextGlyph() {
  return (
    <svg {...svg}>
      <path d="M6.6 4.6H4.4a1.4 1.4 0 0 0-1.4 1.4v4a1.4 1.4 0 0 0 1.4 1.4h2.2M10.8 4.6h.8a1.4 1.4 0 0 1 1.4 1.4v4a1.4 1.4 0 0 1-1.4 1.4h-.8" />
      <path d="M7.6 2.8h2.2M7.6 13.2h2.2M8.7 2.8v10.4" />
    </svg>
  );
}

/** A folder. */
export function FolderGlyph() {
  return (
    <svg {...svg}>
      <path d="M2.6 5A1.4 1.4 0 0 1 4 3.6h2.4l1.4 1.6H12a1.4 1.4 0 0 1 1.4 1.4v5A1.4 1.4 0 0 1 12 13H4a1.4 1.4 0 0 1-1.4-1.4Z" />
    </svg>
  );
}

/** A folder with a link: one on this computer, kept in step. */
export function LinkFolderGlyph() {
  return (
    <svg {...svg}>
      <path d="M8 13H4a1.4 1.4 0 0 1-1.4-1.4V5A1.4 1.4 0 0 1 4 3.6h2.4l1.4 1.6H12a1.4 1.4 0 0 1 1.4 1.4v1.2" />
      <circle cx="11.4" cy="11.4" r="2.6" />
      <path d="M11.4 10.2v2.4M10.2 11.4h2.4" />
    </svg>
  );
}

/** A magnifier. */
export function SearchGlyph() {
  return (
    <svg {...svg}>
      <circle cx="7.2" cy="7.2" r="4.2" />
      <path d="m10.3 10.3 3 3" />
    </svg>
  );
}

/** ›: opens a folder. */
export function ChevronGlyph() {
  return (
    <svg {...svg}>
      <path d="m6.4 4 4 4-4 4" />
    </svg>
  );
}

/** ‹: back up a level. */
export function BackGlyph() {
  return (
    <svg {...svg}>
      <path d="m9.6 4-4 4 4 4" />
    </svg>
  );
}

/** A clock: a rule or task that runs at set times. */
export function ClockGlyph() {
  return SIDE.rules();
}

/** A note with its corner folded: a document in the context. */
export function DocumentGlyph() {
  return SIDE.instructions();
}
