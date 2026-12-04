import { chromeRem } from '../../styles/scale';

/**
 * Open elsewhere: a box open at its top right, an arrow leaving through the
 * gap, as on the card in selffeedcard.svg (10px, 1.1px stroke).
 */
export function OpenOutGlyph({ size = 10.5 }: { size?: number }) {
  return (
    <svg width={chromeRem(size)} height={chromeRem(size)} viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth={52} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M224,96L128,96C109,96 96,109 96,128L96,384C96,403 109,416 128,416L384,416C403,416 416,403 416,384L416,288" />
      <path d="M320,96L416,96L416,192" />
      <path d="M408,104L240,272" />
    </svg>
  );
}

/** Views: an open eye, beside a short video's view count on its thumbnail. */
export function EyeGlyph({ size = 7 }: { size?: number }) {
  return (
    <svg width={chromeRem(size)} height={chromeRem(size)} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M8 3C4.4 3 1.6 5.4.5 8c1.1 2.6 3.9 5 7.5 5s6.4-2.4 7.5-5C14.4 5.4 11.6 3 8 3Zm0 8.2A3.2 3.2 0 1 1 8 4.8a3.2 3.2 0 0 1 0 6.4Zm0-4.9a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4Z" />
    </svg>
  );
}
