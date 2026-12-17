import { rem } from '../../styles/scale';

/*
 * Small icons for media cards and the answer's footer, from chat2.svg where
 * it draws them (512 grid, stroked in currentColor).
 */

/** The link button's arrow: the design's back arrow turned to point up and right. 9.3px, 0.87px stroke. */
export function ArrowUpRightGlyph({ size = 9.3 }: { size?: number }) {
  return (
    <svg width={rem(size)} height={rem(size)} viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth={48} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <g transform="rotate(135 256 256)">
        <path d="M244,400L100,256L244,112" />
        <path d="M120,256L412,256" />
      </g>
    </svg>
  );
}

/** Play, for a video or reel's thumbnail. */
export function PlayGlyph({ size = 14 }: { size?: number }) {
  return (
    <svg width={rem(size)} height={rem(size)} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M5 3.2v9.6c0 .5.55.8.97.53l7.4-4.8a.63.63 0 0 0 0-1.06l-7.4-4.8A.63.63 0 0 0 5 3.2Z" fill="currentColor" />
    </svg>
  );
}

/** Copy: two rounded squares, 11.03px (8.96px drawn), 0.69px stroke. */
export function CopyGlyph({ size = 11.03 }: { size?: number }) {
  return (
    <svg width={rem(size)} height={rem(size)} viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth={32} strokeLinejoin="round" aria-hidden="true">
      <path d="M464,185L464,407C464,438.459 438.459,464 407,464L185,464C153.541,464 128,438.459 128,407L128,185C128,153.541 153.541,128 185,128L407,128C438.459,128 464,153.541 464,185Z" />
      <path d="M383.5,128L384,104C383.913,73.312 358.688,48.087 328,48L112,48C76.93,48.104 48.104,76.93 48,112L48,328C48.087,358.688 73.312,383.913 104,384L128,384" />
    </svg>
  );
}

/** Copied: a tick in the copy icon's place. */
export function CheckGlyph({ size = 11.03 }: { size?: number }) {
  return (
    <svg width={rem(size)} height={rem(size)} viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth={40} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M416,128L192,384L96,288" />
    </svg>
  );
}

/**
 * Thumbs up (or down, turned over), as drawn: 10.03px, 0.65px stroke. Its
 * fill is see-through until chosen (`.sd-thumb__body` in ResponseFooter.css).
 */
export function ThumbGlyph({ down = false, size = 10.03 }: { down?: boolean; size?: number }) {
  return (
    <svg width={rem(size)} height={rem(size)} viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth={33.2} aria-hidden="true">
      <g transform={down ? 'matrix(1 0 0 -1 0 512)' : undefined}>
        <path
          d="M456,192L300,180L323,90.6C329,64 322.22,48.73 300.53,42L265.84,32.15C264.16,31.705 262.373,32.403 261.44,33.87L132.44,236.21C130.987,238.573 128.404,240.018 125.63,240.02L16,240.02L16,448L133.61,448C138.769,447.999 143.895,448.83 148.79,450.46L225.09,475.89C233.248,478.611 241.791,479.999 250.39,480L428.32,480C447.32,480 459.82,466.48 463.55,447.84L496,305.58L496,232C496,209.94 478,194 456,192Z"
          fill="currentColor"
          fillOpacity={0}
          className="sd-thumb__body"
        />
        <path d="M127,240L127,448" />
      </g>
    </svg>
  );
}

/** Close (×). */
export function CloseGlyph({ size = 12 }: { size?: number }) {
  return (
    <svg width={rem(size)} height={rem(size)} viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth={40} strokeLinecap="round" aria-hidden="true">
      <path d="M368,368L144,144M368,144L144,368" />
    </svg>
  );
}

/** Personal context: a head and shoulders. */
export function PersonGlyph({ size = 11 }: { size?: number }) {
  return (
    <svg width={rem(size)} height={rem(size)} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinecap="round" aria-hidden="true">
      <circle cx="8" cy="5.5" r="2.75" />
      <path d="M2.75 14c.6-2.75 2.75-4.25 5.25-4.25s4.65 1.5 5.25 4.25" />
    </svg>
  );
}

/** More: three dots, 1.54px across and 2.57px apart, as drawn. */
export function MoreGlyph() {
  return (
    <svg width={rem(10)} height={rem(10)} viewBox="0 0 10 10" fill="currentColor" aria-hidden="true">
      <circle cx="2.43" cy="5" r="0.77" />
      <circle cx="5" cy="5" r="0.77" />
      <circle cx="7.57" cy="5" r="0.77" />
    </svg>
  );
}
