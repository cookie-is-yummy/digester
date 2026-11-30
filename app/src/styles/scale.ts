/**
 * The interface is drawn in the design's px and scaled by the root font size
 * (`--sd-ui-scale` in tokens.css): CSS is rewritten to rem at build time.
 * These do the same for sizes set from code.
 */

/** A design px length as CSS (rem), for SVG sizes and inline styles. */
export function rem(px: number): string {
  return `${+(px / 16).toFixed(5)}rem`;
}

/** A design px length in screen px, for positions worked out in code. */
export function scaled(px: number): number {
  if (typeof document === 'undefined') return px;
  return (px * parseFloat(getComputedStyle(document.documentElement).fontSize)) / 16;
}
