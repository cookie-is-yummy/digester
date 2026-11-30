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
