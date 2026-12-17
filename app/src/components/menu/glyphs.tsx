import { chromeRem, rem } from '../../styles/scale';

/*
 * Small glyphs for menus and the options under the prompt box. The down
 * chevron is the one in ask.svg (chevron-down-outline: 512 grid, 48 stroke,
 * drawn 8.18px wide); the others are drawn to sit with it.
 */

/** Down chevron after "Project", from ask.svg. Butt ends and a mitred point, as drawn. */
export function ChevronDownGlyph() {
  return (
    <svg viewBox="112 184 288 144" fill="none" stroke="currentColor" strokeWidth={48} strokeMiterlimit={4} aria-hidden="true" style={{ overflow: 'visible', width: chromeRem(8.18), height: chromeRem(4.09) }}>
      <path d="M112,184L256,328L400,184" />
    </svg>
  );
}

/** Right chevron on a row that opens a flyout. */
export function ChevronRightGlyph() {
  return (
    <svg width={rem(10.13)} height={rem(10.13)} viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth={44} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M192,112L336,256L192,400" />
    </svg>
  );
}

/** Tick beside the current choice. */
export function CheckGlyph() {
  return (
    <svg width={rem(13.51)} height={rem(13.51)} viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth={36} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M96,272L208,384L416,144" />
    </svg>
  );
}

/** "+" for "New project": the prompt box's plus, smaller. */
export function MenuPlusGlyph() {
  return (
    <svg width={rem(15.2)} height={rem(15.2)} viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth={32} strokeLinecap="round" aria-hidden="true">
      <path d="M256,112L256,400" />
      <path d="M400,256L112,256" />
    </svg>
  );
}

/** Folder with a small "+" badge, for "Add folder". */
export function FolderPlusGlyph() {
  return (
    <svg width={rem(15.2)} height={rem(15.2)} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 19.5H5.5a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2h3.4a2 2 0 0 1 1.4.6l1.4 1.4h6.8a2 2 0 0 1 2 2v2.5" />
      <circle cx="17" cy="17" r="4.25" />
      <path d="M17 15v4M15 17h4" />
    </svg>
  );
}
