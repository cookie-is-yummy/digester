import { rem } from '../../styles/scale';

/** Small static glyphs used inside sidebar rows (not the animated nav icons). */

export function PlusGlyph() {
  return (
    <svg width={rem(11.73)} height={rem(11.73)} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function MoreGlyph() {
  return (
    <svg width={rem(11.73)} height={rem(11.73)} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="5.5" cy="12" r="1.7" />
      <circle cx="12" cy="12" r="1.7" />
      <circle cx="18.5" cy="12" r="1.7" />
    </svg>
  );
}

/** Right-pointing chevron. Rotate it 90° to point down. */
export function ChevronGlyph() {
  return (
    <svg width={rem(11.73)} height={rem(11.73)} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 6.5l5.5 5.5-5.5 5.5" />
    </svg>
  );
}

/**
 * The section heading's chevron, copied from the design file: a filled
 * chevron pointing down, 7×4px. Rotate it -90° to point right.
 */
export function SectionChevronGlyph() {
  return (
    <svg width={rem(7.33)} height={rem(7.33)} viewBox="0 32 640 640" fill="currentColor" aria-hidden="true">
      <path d="M297.4,470.6C309.9,483.1 330.2,483.1 342.7,470.6L534.7,278.6C547.2,266.1 547.2,245.8 534.7,233.3C522.2,220.8 501.9,220.8 489.4,233.3L320,402.7L150.6,233.4C138.1,220.9 117.8,220.9 105.3,233.4C92.8,245.9 92.8,266.2 105.3,278.7L297.3,470.7L297.4,470.6Z" />
    </svg>
  );
}

/** Filter: three lines, each shorter than the one above. */
export function FilterGlyph() {
  return (
    <svg width={rem(11.73)} height={rem(11.73)} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M4 6.5h16M7 12h10M10 17.5h4" />
    </svg>
  );
}
