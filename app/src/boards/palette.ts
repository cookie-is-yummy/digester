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

/** The board's own colour (as --sd-board-bg): a shape filled with it reads as a cut-out of the canvas. */
export const BACKGROUND: Swatch = { name: 'Background', value: '#faf8f6' };
/** A frame's sheet (as --sd-bg). */
export const PAGE: Swatch = { name: 'Page', value: '#fcfbf9' };
/** Text with no colour of its own (as --sd-strong). */
export const TEXT_COLOUR: Swatch = { name: 'Default', value: '#32241c' };

/**
 * How a kept colour is drawn. The board's own colours (the background, the
 * page, the default text and the Ink line) follow the theme, so a board
 * reads the same in dark; every other colour is drawn as kept (A-013 F43).
 */
const THEMED: Record<string, string> = {
  [BACKGROUND.value]: 'var(--sd-board-bg)',
  [PAGE.value]: 'var(--sd-bg)',
  [TEXT_COLOUR.value]: 'var(--sd-strong)',
  [STRONG[6].value]: 'var(--sd-board-ink)',
};

export function paint(value: string): string;
export function paint(value: string | undefined): string | undefined;
export function paint(value: string | undefined): string | undefined {
  return value === undefined ? undefined : (THEMED[value.toLowerCase()] ?? value);
}

/** Whether a colour follows the theme (see `paint`). */
export const isThemed = (value: string) => value.toLowerCase() in THEMED;

/** What a new shape starts with: the background's colour, a thin dark border. Lines start dark. */
export const DEFAULT_FILL = BACKGROUND.value;
export const DEFAULT_LINE = STRONG[6].value;
export const DEFAULT_BORDER = 1;

/** The sizes text can be set to from the list (any size can be stepped to). */
export const FONT_SIZES = [12, 15, 18, 24, 32, 48, 64, 96] as const;
export const DEFAULT_FONT_SIZE = 15;

/** The widths a line or a shape's border can take, in board units. */
export const STROKE_WIDTHS = [1, 2, 3, 5, 8] as const;
/** A scribble's thicknesses. */
export const SCRIBBLE_WIDTHS = [2, 4, 8, 14, 24] as const;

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
