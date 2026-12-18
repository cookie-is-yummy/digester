/** Contrast between two colours as the browser computed them (WCAG 2), for the design system page. */

type Rgb = [number, number, number];

/** "rgb(1, 2, 3)", "rgb(1 2 3 / 0.5)" or "color(srgb 0.1 0.2 0.3)", as getComputedStyle gives them. */
export function parseColour(css: string): Rgb | null {
  const srgb = css.match(/color\(srgb\s+([\d.e-]+)\s+([\d.e-]+)\s+([\d.e-]+)/);
  if (srgb) return [Number(srgb[1]) * 255, Number(srgb[2]) * 255, Number(srgb[3]) * 255];
  const rgb = css.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/);
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null;
}

function luminance([r, g, b]: Rgb): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrast(a: string, b: string): number | null {
  const x = parseColour(a);
  const y = parseColour(b);
  if (!x || !y) return null;
  const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}

/** What a ratio is good enough for: small text needs 4.5, large text and icons 3. */
export function grade(ratio: number): 'AA' | 'Large only' | 'Fails' {
  return ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'Large only' : 'Fails';
}

/** A colour's alpha (1 when it is solid). */
function alpha(css: string): number {
  const a = css.match(/\/\s*([\d.]+)(%?)\s*\)/) ?? css.match(/rgba\([^)]*,\s*([\d.]+)\s*\)/);
  if (!a) return 1;
  return a[2] === '%' ? Number(a[1]) / 100 : Number(a[1]);
}

/** "#6a4f3f", or "#6a4f3f at 5%" for a tint. */
export function hex(css: string): string {
  const c = parseColour(css);
  if (!c) return css;
  const h = `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
  const a = alpha(css);
  return a < 1 ? `${h} at ${Math.round(a * 100)}%` : h;
}
