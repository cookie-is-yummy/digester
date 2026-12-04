import { useRef, useState, type ReactNode } from 'react';
import { DEFAULT_BORDER, DEFAULT_FILL, DEFAULT_FONT_SIZE, DEFAULT_LINE, FONT_SIZES, NONE, PAGE, paint, SCRIBBLE_WIDTHS, STROKE_WIDTHS, TEXT_COLOUR } from '../../boards/palette';
import { Menu, MenuOption } from '../menu/Menu';
import type { Point } from '../../boards/geometry';
import type { BoardElement, BoardOp, BoardStyle } from '../../boards/types';
import { HintButton } from '../tooltip/HintButton';
import { ColourPopover } from './BoardColour';
import { SelectTiedGlyph, TidyGlyph } from './glyphs';
import './BoardStyleBar.css';

/*
 * The bar over a selection: what can be changed about what's selected.
 * Shapes: fill, border (colour and width), typeface, text size and colour.
 * Lines and arrows: their colour and width. Text: typeface, size and colour.
 * Frames: fill, or none. With several selected, a change applies to each
 * that has it. Then, when the selection is tied to something: select
 * everything tied to it, and tidy that up.
 */

export type StyleBarProps = {
  /** Where it sits: the middle of the selection's top edge (or its bottom, `below`), on screen. */
  at: Point & { below: boolean };
  /** What's selected that has a look (groups' members included). */
  elements: readonly BoardElement[];
  onPreview: (ops: BoardOp[]) => void;
  onCommit: (ops: BoardOp[]) => void;
  onSelectTied?: () => void;
  onTidy?: () => void;
};

type Key = 'fill' | 'stroke' | 'color';

/** What's drawn as a line alone: lines, arrows, open pen paths and scribbles. */
const isLine = (e: BoardElement) => (e.kind === 'shape' && (e.shape === 'line' || e.shape === 'arrow')) || (e.kind === 'path' && !e.closed) || e.kind === 'stroke';
const hasFill = (e: BoardElement) => (e.kind === 'shape' && !isLine(e)) || e.kind === 'frame' || (e.kind === 'path' && e.closed);
const hasStroke = (e: BoardElement) => e.kind === 'shape' || e.kind === 'path' || e.kind === 'stroke';
const hasText = (e: BoardElement) => e.kind === 'text' || (e.kind === 'shape' && !isLine(e));

/** What an element shows when it has no colour of its own for `key`. */
function shown(e: BoardElement, key: Key | 'strokeWidth' | 'font' | 'fontSize'): string | number {
  const s = e.style ?? {};
  switch (key) {
    case 'fill':
      return s.fill ?? (e.kind === 'frame' ? PAGE.value : e.kind === 'path' ? NONE : DEFAULT_FILL);
    case 'stroke':
      return s.stroke ?? (isLine(e) || e.kind === 'path' ? DEFAULT_LINE : NONE);
    case 'strokeWidth':
      return s.strokeWidth ?? (e.kind === 'stroke' ? 4 : isLine(e) || e.kind === 'path' ? 2 : s.stroke ? 1.5 : 0);
    case 'color':
      return s.color ?? TEXT_COLOUR.value;
    case 'font':
      return s.font ?? 'serif';
    case 'fontSize':
      return s.fontSize ?? DEFAULT_FONT_SIZE;
  }
}

function common<T>(list: readonly BoardElement[], get: (e: BoardElement) => T): T | null {
  if (!list.length) return null;
  const first = get(list[0]);
  return list.every((e) => get(e) === first) ? first : null;
}

function styleOps(list: readonly BoardElement[], set: Partial<BoardStyle>): BoardOp[] {
  return [{ op: 'patch', elements: list.map((e) => ({ id: e.id, set: { style: { ...(e.style ?? {}), ...set } } })) }];
}

export function BoardStyleBar({ at, elements, onPreview, onCommit, onSelectTied, onTidy }: StyleBarProps) {
  const [open, setOpen] = useState<Key | null>(null);
  const fillRef = useRef<HTMLButtonElement>(null);
  const strokeRef = useRef<HTMLButtonElement>(null);
  const colorRef = useRef<HTMLButtonElement>(null);
  const sizeRef = useRef<HTMLButtonElement>(null);
  const [sizesOpen, setSizesOpen] = useState(false);

  const fills = elements.filter(hasFill);
  const strokes = elements.filter(hasStroke);
  const texts = elements.filter(hasText);
  const onlyLines = strokes.length > 0 && strokes.every(isLine) && !fills.length && !texts.length;
  const onlyFrames = fills.length > 0 && fills.every((e) => e.kind === 'frame');

  const fill = common(fills, (e) => shown(e, 'fill') as string);
  const stroke = common(strokes, (e) => shown(e, 'stroke') as string);
  const width = common(strokes, (e) => shown(e, 'strokeWidth') as number);
  const color = common(texts, (e) => shown(e, 'color') as string);
  const font = common(texts, (e) => shown(e, 'font') as string);
  const size = common(texts, (e) => shown(e, 'fontSize') as number);
  // A step from each one's own size: to the next size in the list, or by one past either end.
  const step = (dir: 1 | -1) =>
    onCommit(
      texts.flatMap((e) => {
        const now = shown(e, 'fontSize') as number;
        const next = dir > 0 ? (FONT_SIZES.find((f) => f > now) ?? now + 1) : ([...FONT_SIZES].reverse().find((f) => f < now) ?? Math.max(6, now - 1));
        return styleOps([e], { fontSize: next });
      }),
    );

  const groups: ReactNode[] = [];
  if (fills.length) {
    groups.push(
      <button key="fill" ref={fillRef} type="button" className="sd-style__button" aria-label="Fill" title="Fill" aria-haspopup="dialog" aria-expanded={open === 'fill'} data-open={open === 'fill' || undefined} onClick={() => setOpen(open === 'fill' ? null : 'fill')}>
        <Dot value={fill} />
      </button>,
    );
  }
  if (strokes.length) {
    groups.push(
      <button key="stroke" ref={strokeRef} type="button" className="sd-style__button" aria-label={onlyLines ? 'Line' : 'Border'} title={onlyLines ? 'Line' : 'Border'} aria-haspopup="dialog" aria-expanded={open === 'stroke'} data-open={open === 'stroke' || undefined} onClick={() => setOpen(open === 'stroke' ? null : 'stroke')}>
        <Dot value={stroke} ring />
      </button>,
    );
  }
  if (texts.length) {
    groups.push(
      <span key="font" className="sd-style__fonts" role="radiogroup" aria-label="Typeface">
        {(['serif', 'sans'] as const).map((f) => (
          <button
            key={f}
            type="button"
            role="radio"
            aria-checked={font === f}
            className="sd-style__font"
            data-font={f}
            data-on={font === f || undefined}
            aria-label={f === 'serif' ? 'Serif' : 'Sans serif'}
            title={f === 'serif' ? 'Serif' : 'Sans serif'}
            onClick={() => onCommit(styleOps(texts, { font: f }))}
          >
            Ag
          </button>
        ))}
      </span>,
      <span key="size" className="sd-style__size" role="group" aria-label="Text size">
        <button type="button" className="sd-style__step" aria-label="Smaller text" title="Smaller text" onClick={() => step(-1)}>
          −
        </button>
        <button ref={sizeRef} type="button" className="sd-style__sizes" aria-label={`Text size: ${size ?? 'several'}`} title="Text size" aria-haspopup="menu" aria-expanded={sizesOpen} data-open={sizesOpen || undefined} onClick={() => setSizesOpen((o) => !o)}>
          {size ?? '–'}
        </button>
        <button type="button" className="sd-style__step" aria-label="Larger text" title="Larger text" onClick={() => step(1)}>
          +
        </button>
        <Menu open={sizesOpen} onClose={() => setSizesOpen(false)} anchorRef={sizeRef} placement="bottom-start" width={88} aria-label="Text size">
          {FONT_SIZES.map((f) => (
            <MenuOption key={f} title={f} checked={size === f} onSelect={() => onCommit(styleOps(texts, { fontSize: f }))} />
          ))}
        </Menu>
      </span>,
      <button key="color" ref={colorRef} type="button" className="sd-style__button" aria-label="Text colour" title="Text colour" aria-haspopup="dialog" aria-expanded={open === 'color'} data-open={open === 'color' || undefined} onClick={() => setOpen(open === 'color' ? null : 'color')}>
        <span className="sd-style__letter" style={{ borderColor: (color && paint(color)) ?? 'var(--sd-guide)' }}>
          A
        </span>
      </button>,
    );
  }
  const ties = [
    onSelectTied && (
      <HintButton key="tied" label="Select everything tied to this" placement="above" className="sd-style__button" onClick={onSelectTied}>
        <SelectTiedGlyph />
      </HintButton>
    ),
    onTidy && (
      <HintButton key="tidy" label="Tidy up: fewest overlaps and crossings" placement="above" className="sd-style__button" onClick={onTidy}>
        <TidyGlyph />
      </HintButton>
    ),
  ].filter(Boolean);
  if (!groups.length && !ties.length) return null;

  const target = open === 'fill' ? fills : open === 'stroke' ? strokes : texts;
  const anchor = open === 'fill' ? fillRef : open === 'stroke' ? strokeRef : colorRef;
  const key = open ?? 'fill';
  return (
    <div className="sd-style" role="toolbar" aria-label="Style" data-below={at.below || undefined} style={{ left: at.x, top: at.y }} data-board-control>
      {groups}
      {groups.length > 0 && ties.length > 0 && <span className="sd-style__rule" aria-hidden="true" />}
      {ties}
      <ColourPopover
        open={!!open}
        anchorRef={anchor}
        onClose={() => setOpen(null)}
        label={open === 'fill' ? 'Fill' : open === 'stroke' ? (onlyLines ? 'Line' : 'Border') : 'Text colour'}
        value={open === 'fill' ? fill : open === 'stroke' ? stroke : color}
        allowNone={open === 'fill' || (open === 'stroke' && !onlyLines)}
        extras={open === 'fill' && onlyFrames ? [PAGE] : open === 'color' ? [TEXT_COLOUR] : []}
        onPreview={(v) => onPreview(styleOps(target, { [key]: v }))}
        onPick={(v) => {
          // A border given a colour but no width gets a thin one, so it shows.
          const set: Partial<BoardStyle> = { [key]: v };
          if (open === 'stroke' && v !== NONE && !width) set.strokeWidth = DEFAULT_BORDER;
          onCommit(styleOps(target, set));
        }}
        widths={open === 'stroke' ? { options: strokes.every((e) => e.kind === 'stroke') ? SCRIBBLE_WIDTHS : STROKE_WIDTHS, value: width, onPick: (w) => onCommit(styleOps(strokes, { strokeWidth: w, ...(stroke === NONE ? { stroke: DEFAULT_LINE } : {}) })) } : undefined}
      />
    </div>
  );
}

/** A colour as a dot (a ring, for a border); none is struck through, several is a split dot. */
function Dot({ value, ring }: { value: string | null; ring?: boolean }) {
  if (value === null) return <span className="sd-style__dot" data-mixed aria-hidden="true" />;
  if (value === NONE) return <span className="sd-style__dot" data-none aria-hidden="true" />;
  return <span className="sd-style__dot" data-ring={ring || undefined} style={ring ? { borderColor: paint(value) } : { background: paint(value) }} aria-hidden="true" />;
}
