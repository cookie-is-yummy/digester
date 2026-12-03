/*
 * The board's icons: its tools (drawn as in board.svg: 1.5 strokes in the
 * icon colour, rounded) and the small glyphs on its cards and menus.
 */

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export function SelectToolGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path d="M3.6 2.9 14.4 7.4c.5.2.5.9 0 1.1l-4.3 1.6a1 1 0 0 0-.6.6l-1.6 4.3c-.2.5-.9.5-1.1 0L2.9 3.6c-.2-.5.3-.9.7-.7Z" {...S} />
    </svg>
  );
}

export function NodeToolGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path d="M3.5 13.5C5 7 9 4.5 14.5 4.5" {...S} />
      <rect x="1.8" y="11.8" width="3.4" height="3.4" rx=".6" {...S} />
      <rect x="12.8" y="2.8" width="3.4" height="3.4" rx=".6" {...S} />
      <path d="M8.6 6.2 6 3.6" {...S} />
      <circle cx="5.4" cy="3" r="1.1" {...S} />
    </svg>
  );
}

export function HandToolGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path d="M6 9.5V4.2a1.1 1.1 0 0 1 2.2 0V8m0-4.8V2.9a1.1 1.1 0 0 1 2.2 0V8m0-4.3a1.1 1.1 0 0 1 2.2 0V8.6m0-2.6a1.1 1.1 0 0 1 2.2 0v4.3c0 3-2 5.2-4.9 5.2H9c-1.6 0-2.7-.7-3.6-2L3.3 10.6a1.1 1.1 0 0 1 1.7-1.4L6 10.2" {...S} />
    </svg>
  );
}

export function LinkToolGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <circle cx="4" cy="13.5" r="1.9" {...S} />
      <circle cx="14" cy="4.5" r="1.9" {...S} />
      <path d="M5.8 12.6c3.8-.4 2.6-6.8 6.4-7.2" {...S} />
    </svg>
  );
}

export function FrameToolGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path d="M6 2.5v13M12 2.5v13M2.5 6h13M2.5 12h13" {...S} />
    </svg>
  );
}

export function RectToolGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <rect x="3" y="3" width="12" height="12" rx="2.6" {...S} />
    </svg>
  );
}

export function EllipseToolGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <circle cx="9" cy="9" r="6.2" {...S} />
    </svg>
  );
}

export function TriangleToolGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path d="M9 3.2 15.2 14.4H2.8Z" {...S} />
    </svg>
  );
}

export function DiamondToolGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path d="M9 2.6 15.4 9 9 15.4 2.6 9Z" {...S} />
    </svg>
  );
}

export function LineToolGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path d="M3.5 14.5 14.5 3.5" {...S} />
    </svg>
  );
}

export function ArrowToolGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path d="M3.5 14.5 14.5 3.5M8.5 3.5h6v6" {...S} />
    </svg>
  );
}

/** A fountain-pen nib, tip down to the left and flat at the end: its outline, and the hole at the end of the slit (drawn as one filled shape). */
export function PenToolGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 30 30" aria-hidden="true">
      <g transform="matrix(0.937323 0 0 0.937323 -314.896674 -32.159812)">
        <path
          fill="currentColor"
          fillRule="evenodd"
          d="M337.483,36.484C339.952,33.924 340.422,33.99 344.433,34.835C353.95,36.838 356.497,37.169 359.203,38.959C365.297,42.99 365.371,48.684 365.481,49.503C365.996,53.344 368.38,53.072 367.74,55.586C367.587,56.186 366.061,57.755 365.895,57.926C364.424,59.439 364.411,59.4 362.928,60.896C358.982,64.876 357.365,67.873 353.8,65.127C350.995,62.967 349.238,64.977 344.387,61.649C338.095,57.332 338.455,51.805 336.204,41.575C335.41,37.964 336.685,37.63 337.483,36.484ZM340.746,37.483C341.332,38.09 345.921,42.847 348.285,44.859C349.393,45.802 352.211,44.174 354.461,45.564C359.916,48.935 356.811,56.319 351.463,55.918C348.742,55.713 346.041,53.093 346.503,49.5C346.546,49.169 346.646,48.848 346.693,48.518C346.929,46.863 346.647,46.783 342.38,42.623C339.291,39.611 339.264,38.926 338.528,39.538C338.031,39.952 339.325,44.04 339.751,46.452C341.051,53.804 341.923,59.124 349.549,61.309C352.214,62.073 352.801,61.205 355.264,62.915C357.179,64.244 358.022,62.332 363.688,56.682C365.174,55.199 365.261,54.914 364.379,53.583C362.871,51.308 363.415,51.108 362.838,48.437C361.858,43.897 359.579,42.097 357.364,40.734C354.978,39.266 351.988,39.054 345.49,37.551C341.95,36.732 341.936,36.694 341.642,36.803C341.29,36.933 341.098,37.353 340.746,37.483ZM349.91,47.953C349.749,48.256 348.472,49.678 349.245,51.622C350.21,54.052 353.735,54.025 354.6,51.546C355.278,49.604 353.982,48.353 353.782,48.159C352.202,46.634 350.162,47.863 349.91,47.953Z"
        />
      </g>
    </svg>
  );
}

/** Smoothing: a wavering line made smooth. */
export function SmoothGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path d="M2.8 12.6c1.6-4.4 3.6-6.6 6-6.6s4.2 1.8 6.4 1.8" {...S} />
      <path d="M2.8 15.2 4 14l.8.9 1.3-1.5.9.8" {...S} opacity=".45" />
    </svg>
  );
}

export function TextToolGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path d="M3.5 4.4V3h11v1.4M9 3v12M7 15h4" {...S} />
    </svg>
  );
}

export function CommentToolGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path d="M3 9a6 6 0 1 1 3.1 5.3L3 15l.8-2.9A6 6 0 0 1 3 9Z" {...S} />
    </svg>
  );
}

export function ScribbleToolGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path d="M3 9.6c2-3 4.7-5.5 5.6-4.7.9.8-4.7 6.3-3.6 7.2 1 .9 5.5-5.2 6.6-4.3 1.1.9-3 5.4-1.9 6 .9.5 2.6-1.3 4.3-2.6" {...S} />
    </svg>
  );
}

/** The small corner mark on a tool with variants (a flyout). */
export function VariantMark() {
  return (
    <svg className="sd-board-tool__mark" width="6" height="6" viewBox="0 0 6 6" aria-hidden="true">
      <path d="M5 1v3a1 1 0 0 1-1 1H1" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export function PlayGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d="M4 2.6v8.8c0 .5.5.8.9.5l6.6-4.4a.6.6 0 0 0 0-1L4.9 2.1c-.4-.3-.9 0-.9.5Z" fill="currentColor" />
    </svg>
  );
}

export function ExpandGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M7.5 1.5h3v3M4.5 10.5h-3v-3M10.5 1.5 7 5M1.5 10.5 5 7" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ArrowEndGlyph({ arrow }: { arrow: 'none' | 'end' | 'start' | 'both' }) {
  return (
    <svg width="18" height="12" viewBox="0 0 18 12" aria-hidden="true">
      <path d="M2.5 6h13" {...S} />
      {(arrow === 'end' || arrow === 'both') && <path d="m12.5 3 3 3-3 3" {...S} />}
      {(arrow === 'start' || arrow === 'both') && <path d="m5.5 3-3 3 3 3" {...S} />}
    </svg>
  );
}

export function TrashGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d="M2.5 3.8h9M5.6 3.8V2.6h2.8v1.2M3.7 3.8l.6 7.2c0 .5.4.8.9.8h3.6c.5 0 .9-.3.9-.8l.6-7.2" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function LabelGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d="M2 3.2v3.3c0 .3.1.5.3.7l4.6 4.6c.4.4 1 .4 1.4 0l3.3-3.3c.4-.4.4-1 0-1.4L7 2.5a1 1 0 0 0-.7-.3H3a1 1 0 0 0-1 1Z" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
      <circle cx="4.7" cy="4.9" r=".9" fill="currentColor" />
    </svg>
  );
}

export function ChevronGlyph() {
  return (
    <svg width="9" height="9" viewBox="0 0 9 9" aria-hidden="true">
      <path d="m2.2 3.4 2.3 2.3 2.3-2.3" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PlusGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M6 2.2v7.6M2.2 6h7.6" {...S} />
    </svg>
  );
}

export function EyedropperGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d="m8.1 3.6 2.3 2.3M2.6 11.4l.3-1.8 5.3-5.3 1.5 1.5-5.3 5.3-1.8.3ZM9 2.7l.9-.9a1.2 1.2 0 0 1 1.7 0l.6.6a1.2 1.2 0 0 1 0 1.7l-.9.9" {...S} strokeWidth={1.3} />
    </svg>
  );
}

/** Snapping to other elements: a magnet. */
export function MagnetGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3.5 3v5a4.5 4.5 0 0 0 9 0V3M3.5 5.6h2.6M9.9 5.6h2.6M6.1 3v5a1.9 1.9 0 0 0 3.8 0V3" {...S} strokeWidth={1.3} />
    </svg>
  );
}

/** Everything tied to the selection: three dots joined. */
export function SelectTiedGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="3.6" cy="4.2" r="1.7" {...S} strokeWidth={1.3} />
      <circle cx="12.4" cy="5" r="1.7" {...S} strokeWidth={1.3} />
      <circle cx="7.6" cy="12" r="1.7" {...S} strokeWidth={1.3} />
      <path d="M5.3 4.4c2 .1 3.4.2 5.4.5M4.5 5.8c.8 2.2 1.6 3.7 2.4 4.6M11.6 6.6c-.7 2-1.6 3.4-2.6 4.3" {...S} strokeWidth={1.3} />
    </svg>
  );
}

/** Tidy up: blocks set out with room between them. */
export function TidyGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="2" y="2.5" width="5" height="4" rx="1" {...S} strokeWidth={1.3} />
      <rect x="9" y="9.5" width="5" height="4" rx="1" {...S} strokeWidth={1.3} />
      <path d="M7 4.5c2.6 0 4.5 1.4 4.5 5" {...S} strokeWidth={1.3} />
      <path d="M2.3 10.6h3.2M2.3 13h4.4M10.5 3.4h3.2" {...S} strokeWidth={1.3} />
    </svg>
  );
}

/** A collection: cards stacked. */
export function CollectionGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="3.5" y="5" width="9" height="8.5" rx="1.6" {...S} />
      <path d="M5 3h6M6.5 1.2h3" {...S} />
    </svg>
  );
}
