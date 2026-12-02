/*
 * The colours a board offers: a soft row (fills, notes) and a strong row
 * (lines, text, bold fills), as data. Colours are kept on elements as
 * hex, so an agent reading a board, or an export, sees the colour itself.
 * Colours the person makes are remembered on this device, newest first.
 */

export type Swatch = { name: string; value: string };

export const SOFT: readonly Swatch[] = [
  { name: 'Butter', value: '#fdf0c4' },
  { name: 'Peach', value: '#fbdcc8' },
  { name: 'Rose', value: '#f8d4d8' },
  { name: 'Lilac', value: '#e6dcf3' },
  { name: 'Sky', value: '#d6e6f7' },
  { name: 'Mint', value: '#d5eddf' },
  { name: 'White', value: '#ffffff' },
];

export const STRONG: readonly Swatch[] = [
  { name: 'Amber', value: '#e0a63a' },
  { name: 'Terracotta', value: '#c8734f' },
  { name: 'Raspberry', value: '#c2566a' },
  { name: 'Plum', value: '#7a5c9e' },
  { name: 'Blue', value: '#3e7cc2' },
  { name: 'Green', value: '#4f9a6c' },
  { name: 'Ink', value: '#58463c' },
];

/** What a new shape, line and frame start with. */
export const DEFAULT_FILL = SOFT[0].value;
export const DEFAULT_LINE = STRONG[6].value;

/** The widths a line or a shape's border can take, in board units. */
export const STROKE_WIDTHS = [1, 2, 3, 5, 8] as const;

/** "None": no fill, or no border. */
export const NONE = 'none';

const KEY = 'sd.boards.colours.v1';
const MAX = 7;

export function recentColours(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(raw) ? raw.filter((c): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)).slice(0, MAX) : [];
  } catch {
    return [];
  }
}

/** Remembers a colour the person made (not one from the palette). */
export function rememberColour(value: string): void {
  const v = value.toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(v) || [...SOFT, ...STRONG].some((s) => s.value === v)) return;
  try {
    localStorage.setItem(KEY, JSON.stringify([v, ...recentColours().filter((c) => c !== v)].slice(0, MAX)));
  } catch {
    // Not kept (private window, storage full): the colour still applies.
  }
}

export const isHex = (v: string) => /^#[0-9a-f]{6}$/i.test(v);

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (x: number) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** Whether light text reads better than dark on a fill (WCAG contrast against the page colour and the text colour). */
export function isDark(hex: string): boolean {
  if (!isHex(hex)) return false;
  const lum = (h: string) => {
    const lin = (c: number) => {
      const v = c / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    const [r, g, b] = hexToRgb(h);
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  };
  const l = lum(hex);
  return (lum('#fcfbf9') + 0.05) / (l + 0.05) > (l + 0.05) / (lum('#32241c') + 0.05);
}
