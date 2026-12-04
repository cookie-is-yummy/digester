import { useEffect, useRef, useState, type RefObject } from 'react';
import { HexColorPicker } from 'react-colorful';
import { BACKGROUND, hexToRgb, isHex, NONE, paint, recentColours, rememberColour, rgbToHex, SOFT, STRONG, type Swatch } from '../../boards/palette';
import { Popover } from '../menu/Popover';
import { EyedropperGlyph, PlusGlyph } from './glyphs';
import './BoardColour.css';

/*
 * Choosing a colour: the palette (soft, then strong), colours made here
 * before, and "+" for a colour of one's own (drag in the square and the
 * hue strip, type its hex or red, green and blue, or pick it off the
 * screen). Dragging shows the colour as it goes (`onPreview`); it's kept
 * when the popover closes, or at once for a swatch (`onPick`).
 */

export type ColourPopoverProps = {
  open: boolean;
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  label: string;
  /** The colour now, or null when the selection has several. */
  value: string | null;
  /** Offer "None" (no fill, no border) and, under it, the board's background colour. */
  allowNone?: boolean;
  /** Swatches for this choice alone, before your own colours: a frame's "Page", text's "Default". */
  extras?: readonly Swatch[];
  onPreview: (value: string) => void;
  onPick: (value: string) => void;
  /** A border or line's width under the colours. */
  widths?: { options: readonly number[]; value: number | null; onPick: (w: number) => void };
};

type EyeDropperCtor = new () => { open: () => Promise<{ sRGBHex: string }> };
const eyeDropper = (): EyeDropperCtor | undefined => (window as unknown as { EyeDropper?: EyeDropperCtor }).EyeDropper;

export function ColourPopover({ open, anchorRef, onClose, label, value, allowNone, extras = [], onPreview, onPick, widths }: ColourPopoverProps) {
  const inPalette = (v: string | null) => !!v && [...SOFT, ...STRONG, BACKGROUND, ...extras].some((s) => s.value === v.toLowerCase());
  const [custom, setCustom] = useState(false);
  const [draft, setDraft] = useState<string>(value && isHex(value) ? value : '#c8734f');
  const pending = useRef<string | null>(null);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setRecent(recentColours());
    setCustom(!!value && isHex(value) && !inPalette(value));
    setDraft(value && isHex(value) ? value : '#c8734f');
    pending.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const preview = (v: string) => {
    setDraft(v);
    pending.current = v;
    onPreview(v);
  };
  const pick = (v: string) => {
    pending.current = null;
    if (isHex(v) && !inPalette(v)) rememberColour(v);
    onPick(v);
  };
  const close = () => {
    if (pending.current) pick(pending.current);
    onClose();
  };

  const swatch = (s: Swatch | { name: string; value: string }) => (
    <button
      key={s.value}
      type="button"
      className="sd-colour__swatch"
      data-on={value?.toLowerCase() === s.value || undefined}
      data-none={s.value === NONE || undefined}
      style={s.value === NONE ? undefined : { background: paint(s.value) }}
      aria-label={s.name}
      aria-pressed={value?.toLowerCase() === s.value}
      title={s.name}
      onClick={() => pick(s.value)}
    />
  );

  const [r, g, b] = hexToRgb(isHex(draft) ? draft : '#000000');
  const Dropper = eyeDropper();

  return (
    <Popover open={open} onClose={close} anchorRef={anchorRef} placement="bottom-start" offset={8} className="sd-menu sd-colour" role="dialog" aria-label={label}>
      <p className="sd-colour__heading">{label}</p>
      <div className="sd-colour__grid" data-none={allowNone || undefined}>
        {allowNone && swatch({ name: 'None', value: NONE })}
        {SOFT.map(swatch)}
        {allowNone && swatch(BACKGROUND)}
        {STRONG.map(swatch)}
      </div>
      <div className="sd-colour__row">
        {extras.map(swatch)}
        {recent.map((c) => swatch({ name: c, value: c }))}
        <button type="button" className="sd-colour__swatch sd-colour__add" data-on={custom || undefined} aria-expanded={custom} aria-label="Your own colour" title="Your own colour" onClick={() => {
            if (!custom && value && isHex(value)) setDraft(value);
            setCustom(!custom);
          }}>
          <PlusGlyph />
        </button>
      </div>
      {custom && (
        <div className="sd-colour__custom">
          <HexColorPicker color={isHex(draft) ? draft : '#000000'} onChange={preview} />
          <div className="sd-colour__fields">
            <label className="sd-colour__field sd-colour__field--hex">
              <span>Hex</span>
              <HexInput value={draft} onDone={pick} />
            </label>
            {(['R', 'G', 'B'] as const).map((ch, i) => (
              <label key={ch} className="sd-colour__field">
                <span>{ch}</span>
                <input
                  type="number"
                  min={0}
                  max={255}
                  value={[r, g, b][i]}
                  onChange={(e) => {
                    const rgb = [r, g, b];
                    rgb[i] = Number(e.target.value) || 0;
                    preview(rgbToHex(rgb[0], rgb[1], rgb[2]));
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && pick(draft)}
                />
              </label>
            ))}
            {Dropper && (
              <button
                type="button"
                className="sd-colour__dropper"
                aria-label="Pick a colour from the screen"
                title="Pick a colour from the screen"
                onClick={() => {
                  new Dropper()
                    .open()
                    .then((res) => {
                      setDraft(res.sRGBHex);
                      pick(res.sRGBHex);
                    })
                    .catch(() => undefined);
                }}
              >
                <EyedropperGlyph />
              </button>
            )}
          </div>
        </div>
      )}
      {widths && (
        <>
          <p className="sd-colour__heading">Width</p>
          <div className="sd-colour__widths" role="radiogroup" aria-label="Width">
            {widths.options.map((w) => (
              <button key={w} type="button" role="radio" aria-checked={widths.value === w} className="sd-colour__width" data-on={widths.value === w || undefined} title={`${w}`} onClick={() => widths.onPick(w)}>
                <span style={{ height: Math.max(1, Math.min(w, 6)) }} />
              </button>
            ))}
          </div>
        </>
      )}
    </Popover>
  );
}

function HexInput({ value, onDone }: { value: string; onDone: (v: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const done = () => {
    const v = text.trim().startsWith('#') ? text.trim() : `#${text.trim()}`;
    if (isHex(v)) onDone(v.toLowerCase());
    else setText(value);
  };
  return <input value={text} maxLength={7} spellCheck={false} onChange={(e) => setText(e.target.value)} onBlur={done} onKeyDown={(e) => e.key === 'Enter' && done()} />;
}
