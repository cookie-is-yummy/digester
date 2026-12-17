import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import type { BoardElement, CollectionElement, FrameElement, MediaElement, PathElement, ShapeElement, StrokeElement, TextElement } from '../../boards/types';
import { pathD, strokeD, toLocal } from '../../boards/vector';
import { embedTarget, posterFor, PLATFORM_NAMES } from '../embed/platforms';
import { PlatformMark } from '../embed/platformMarks';
import { OpenOutGlyph } from '../embed/glyphs';
import { DEFAULT_FILL, DEFAULT_LINE, isDark, isThemed, paint } from '../../boards/palette';
import { CollectionGlyph, ExpandGlyph, PlayGlyph } from './glyphs';
import { DialogCloseGlyph } from '../rules/glyphs';
import './BoardElements.css';

/*
 * How each kind of element looks on the board, at board scale (the canvas
 * zooms them all at once). The same views draw the Boards page's
 * previews, `still`: nothing plays or can be typed in there.
 */

export type ElementViewProps = {
  element: BoardElement;
  /** Placed relative to this point (a frame's corner for what's in it). */
  origin?: { x: number; y: number };
  still?: boolean;
  /** Typing in it (text, a shape's text). */
  editing?: boolean;
  onText?: (text: string, height?: number) => void;
  onEndEdit?: () => void;
  /** A video playing on its card. */
  playing?: boolean;
  onPlay?: () => void;
  onFocusPlay?: () => void;
  onOpenLink?: (url: string) => void;
  /** A collection's contents (for its stack and count). */
  members?: readonly BoardElement[];
  /** Opens or closes a collection. */
  onToggle?: () => void;
  /** Faded back: not among what's being found. */
  dimmed?: boolean;
};

export function elementStyle(e: BoardElement, origin = { x: 0, y: 0 }): CSSProperties {
  return {
    left: e.x - origin.x,
    top: e.y - origin.y,
    width: e.w,
    height: e.h,
    transform: e.rotation ? `rotate(${e.rotation}deg)` : undefined,
  };
}

/** What's typed on a board is set in the serif unless the person chose the sans; labels and captions stay sans. */
export const fontFamily = (font?: 'sans' | 'serif') => (font === 'sans' ? 'var(--sd-font)' : 'var(--sd-font-response)');

export function BoardElementView(props: ElementViewProps) {
  const { element: e, origin } = props;
  if (e.kind === 'group') return null;
  return (
    <div className={`sd-board-el sd-board-el--${e.kind}`} data-el={e.id} data-dimmed={props.dimmed || undefined} style={elementStyle(e, origin)}>
      {e.kind === 'media' ? (
        <MediaCard {...props} element={e} />
      ) : e.kind === 'text' ? (
        <TextView {...props} element={e} />
      ) : e.kind === 'shape' ? (
        <ShapeView {...props} element={e} />
      ) : e.kind === 'frame' ? (
        <FrameFill element={e} />
      ) : e.kind === 'path' ? (
        <PathView element={e} />
      ) : e.kind === 'stroke' ? (
        <StrokeView element={e} />
      ) : e.kind === 'collection' ? (
        <CollectionView {...props} element={e} />
      ) : (
        <div className="sd-board-el__placeholder">{e.kind}</div>
      )}
    </div>
  );
}

/**
 * A textarea that sits exactly over the text it edits and is always as
 * tall as what's in it (so earlier lines never scroll out of sight). Each
 * change reports the text and that height, for the element to grow to.
 */
function EditText({ value, style, onText, onEndEdit, centred }: { value: string; style: CSSProperties; onText?: (t: string, h?: number) => void; onEndEdit?: () => void; centred?: boolean }) {
  const area = useRef<HTMLTextAreaElement>(null);
  const fit = () => {
    const a = area.current;
    if (!a) return undefined;
    a.style.height = '0px';
    const h = a.scrollHeight;
    a.style.height = `${h}px`;
    return h;
  };
  useLayoutEffect(() => {
    const a = area.current;
    if (!a) return;
    fit();
    a.focus({ preventScroll: true });
    a.setSelectionRange(a.value.length, a.value.length);
  }, []);
  useLayoutEffect(() => {
    fit();
  }, [value, style.fontFamily, style.fontSize]);
  return (
    <textarea
      ref={area}
      className={`sd-board-edit${centred ? ' sd-board-edit--centred' : ''}`}
      style={style}
      value={value}
      spellCheck
      rows={1}
      onChange={(ev) => onText?.(ev.target.value, fit())}
      onBlur={onEndEdit}
      onPointerDown={(ev) => ev.stopPropagation()}
      onKeyDown={(ev) => {
        ev.stopPropagation();
        if (ev.key === 'Escape') (ev.target as HTMLTextAreaElement).blur();
      }}
    />
  );
}

let probe: HTMLDivElement | null = null;

/**
 * How tall text is when laid out `width` wide in an element's style (its
 * typeface and size, at `lineHeight`): measured off-screen, as the board
 * lays it out. For fitting a text box or shape to its words after its
 * text size or typeface changes.
 */
export function measureText(text: string, width: number, style: { font?: 'serif' | 'sans'; fontSize?: number } | undefined, lineHeight: number): number {
  if (!probe) {
    probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    Object.assign(probe.style, { position: 'absolute', left: '-99999px', top: '0', visibility: 'hidden', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' });
  }
  if (!probe.isConnected) document.body.appendChild(probe);
  Object.assign(probe.style, { width: `${Math.max(1, width)}px`, fontFamily: fontFamily(style?.font), fontSize: `${style?.fontSize ?? 15}px`, lineHeight: String(lineHeight) });
  // An empty last line still takes a line.
  probe.textContent = !text || text.endsWith('\n') ? `${text}\u200b` : text;
  return probe.getBoundingClientRect().height;
}

/**
 * Text's colour: its own, or with none, the theme's on the page's colours
 * and on no fill, and on any other fill whichever of dark and light reads on
 * it (a kept colour stays the same in dark, so its text does too).
 */
function textColour(color: string | undefined, fill: string | undefined): string {
  if (color) return paint(color);
  if (!fill || fill === 'none' || isThemed(fill)) return 'var(--sd-strong)';
  return isDark(fill) ? '#fcfbf9' : '#32241c';
}

function textStyle(e: TextElement | ShapeElement): CSSProperties {
  const s = e.style ?? {};
  return {
    color: textColour(s.color, e.kind === 'shape' ? (s.fill ?? DEFAULT_FILL) : s.fill),
    fontFamily: fontFamily(s.font),
    fontSize: s.fontSize ?? 15,
    textAlign: s.align ?? (e.kind === 'shape' ? 'center' : 'left'),
  };
}

function TextView({ element: e, editing, onText, onEndEdit }: ElementViewProps & { element: TextElement }) {
  const s = e.style ?? {};
  const box: CSSProperties = { ...textStyle(e), borderColor: paint(s.stroke) ?? 'transparent', background: paint(s.fill) ?? 'transparent' };
  return (
    <div className="sd-board-text" data-boxed={s.stroke ? '' : undefined} style={box}>
      {editing ? <EditText value={e.text} style={textStyle(e)} onText={onText} onEndEdit={onEndEdit} /> : <div className="sd-board-text__body">{e.text || '​'}</div>}
    </div>
  );
}

function shapeOutline(e: ShapeElement, sw: number) {
  const { w, h } = e;
  const i = sw / 2;
  switch (e.shape) {
    case 'rect':
      return <rect x={i} y={i} width={Math.max(0, w - sw)} height={Math.max(0, h - sw)} rx={Math.min(e.style?.radius ?? 0, w / 2, h / 2)} />;
    case 'ellipse':
      return <ellipse cx={w / 2} cy={h / 2} rx={Math.max(0, w / 2 - i)} ry={Math.max(0, h / 2 - i)} />;
    case 'triangle':
      return <polygon points={`${w / 2},${i} ${w - i},${h - i} ${i},${h - i}`} />;
    case 'diamond':
      return <polygon points={`${w / 2},${i} ${w - i},${h / 2} ${w / 2},${h - i} ${i},${h / 2}`} />;
    default: {
      const [x1, x2] = e.flipX ? [w, 0] : [0, w];
      const [y1, y2] = e.flipY ? [h, 0] : [0, h];
      // An arrow's head, in the line's own colour, sized to its width.
      const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
      const k = Math.max(1, sw / 2);
      return (
        <>
          <line x1={x1} y1={y1} x2={x2} y2={y2} />
          {e.shape === 'arrow' && <path d={`M ${-9 * k} ${-5.5 * k} L 0 0 L ${-9 * k} ${5.5 * k}`} transform={`translate(${x2} ${y2}) rotate(${angle})`} />}
        </>
      );
    }
  }
}

function ShapeView({ element: e, editing, onText, onEndEdit }: ElementViewProps & { element: ShapeElement }) {
  const s = e.style ?? {};
  const line = e.shape === 'line' || e.shape === 'arrow';
  const sw = s.strokeWidth ?? (line ? 2 : s.stroke ? 1.5 : 0);
  return (
    <>
      <svg className="sd-board-shape" width={e.w} height={e.h} viewBox={`0 0 ${e.w} ${e.h}`} overflow="visible" aria-hidden="true">
        <g style={{ fill: line ? 'none' : paint(s.fill ?? DEFAULT_FILL), stroke: paint(s.stroke ?? (line ? DEFAULT_LINE : 'none')) }} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          {shapeOutline(e, sw)}
        </g>
      </svg>
      {!line && (editing || e.text) && (
        <div className="sd-board-shape__text" style={textStyle(e)}>
          {editing ? <EditText value={e.text ?? ''} style={textStyle(e)} onText={onText} onEndEdit={onEndEdit} centred /> : <span>{e.text}</span>}
        </div>
      )}
    </>
  );
}

/** Lines are 2 wide unless set; what's drawn is what can be clicked (with a little room round a line). */
const HIT = 10;

function PathView({ element: e }: { element: PathElement }) {
  const s = e.style ?? {};
  const d = pathD(toLocal(e.points, e.w, e.h), e.closed);
  const sw = s.strokeWidth ?? 2;
  const fill = e.closed && s.fill && s.fill !== 'none' ? s.fill : 'none';
  return (
    <svg className="sd-board-draw" width={e.w} height={e.h} viewBox={`0 0 ${e.w} ${e.h}`} overflow="visible" aria-hidden="true">
      <path className="sd-board-draw__hit" d={d} strokeWidth={sw + HIT} data-filled={fill !== 'none' || undefined} />
      <path d={d} style={{ fill: paint(fill), stroke: paint(s.stroke && s.stroke !== 'none' ? s.stroke : fill === 'none' ? DEFAULT_LINE : 'none') }} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function StrokeView({ element: e }: { element: StrokeElement }) {
  const s = e.style ?? {};
  const local = e.points.map((p): [number, number, number?] => (p[2] === undefined ? [p[0] * e.w, p[1] * e.h] : [p[0] * e.w, p[1] * e.h, p[2]]));
  const sw = s.strokeWidth ?? 4;
  const centre = local.length ? `M ${local.map((p) => `${p[0]} ${p[1]}`).join(' L ')}` : '';
  return (
    <svg className="sd-board-draw" width={e.w} height={e.h} viewBox={`0 0 ${e.w} ${e.h}`} overflow="visible" aria-hidden="true">
      <path className="sd-board-draw__hit" d={centre} strokeWidth={sw + HIT} />
      <path d={strokeD(local, sw, e.smoothing)} style={{ fill: paint(s.stroke ?? DEFAULT_LINE) }} />
    </svg>
  );
}

function FrameFill({ element: e }: { element: FrameElement }) {
  const fill = e.style?.fill;
  return <div className="sd-board-frame" data-unfilled={fill === 'none' || undefined} style={fill && fill !== 'none' ? { background: paint(fill) } : undefined} />;
}

/*
 * A collection. Closed: its first three things fanned in a stack, with its
 * name and how many are in it. Open: a sheet with a header, what's in it
 * laid out on the sheet by the canvas.
 */
const FAN = [
  { r: -8, x: -22, y: -10, s: 0.9 },
  { r: 7, x: 22, y: -6, s: 0.9 },
  { r: 0, x: 0, y: 8, s: 1 },
];

function CollectionView({ element: e, members = [], still, onToggle }: ElementViewProps & { element: CollectionElement }) {
  const media = [...members].sort((a, b) => (a.order < b.order ? -1 : a.order > b.order ? 1 : 0)).filter((m): m is MediaElement => m.kind === 'media');
  const count = `${members.length} ${members.length === 1 ? 'thing' : 'things'}`;
  if (e.open)
    return (
      <div className="sd-board-coll sd-board-coll--open">
        <div className="sd-board-coll__head">
          <CollectionGlyph />
          <span className="sd-board-coll__name" data-collection-name>
            {e.name}
          </span>
          <span className="sd-board-coll__count">{count}</span>
          {!still && (
            <button type="button" className="sd-board-coll__close" aria-label="Close the collection" title="Close the collection" data-board-control onClick={onToggle}>
              <DialogCloseGlyph />
            </button>
          )}
        </div>
      </div>
    );
  // The front card is the first; the two behind it fan out.
  const shown = media.slice(0, 3);
  const cards = shown.map((m, i) => ({ m, fan: FAN[3 - shown.length + (shown.length - 1 - i)] })).reverse();
  return (
    <div className="sd-board-coll">
      <div className="sd-board-coll__stack">
        {cards.map(({ m, fan }) => (
          <StackCard key={m.id} element={m} style={{ transform: `translate(${fan.x}px, ${fan.y}px) rotate(${fan.r}deg) scale(${fan.s})` }} />
        ))}
      </div>
      <div className="sd-board-coll__caption">
        <CollectionGlyph />
        <span className="sd-board-coll__name">{e.name}</span>
        <span className="sd-board-coll__count">{members.length}</span>
      </div>
    </div>
  );
}

function StackCard({ element: e, style }: { element: MediaElement; style: CSSProperties }) {
  const poster = posterFor(e.media.url, e.media.image);
  return (
    <div className="sd-board-coll__card" style={style}>
      {poster ? (
        <img src={poster} alt="" draggable={false} loading="lazy" referrerPolicy="no-referrer" />
      ) : e.media.excerpt ? (
        <p>“{e.media.excerpt}”</p>
      ) : (
        <span className="sd-board-coll__blank">
          <PlatformMark platform={embedTarget(e.media.url).platform} size={24} />
        </span>
      )}
    </div>
  );
}

/** A video, reel, post, song or article: its thumbnail and title, as board.svg's cards. */
function MediaCard({ element: e, still, playing, onPlay, onFocusPlay, onOpenLink }: ElementViewProps & { element: MediaElement }) {
  const m = e.media;
  const target = embedTarget(m.url);
  const poster = posterFor(m.url, m.image);
  const canPlay = !!target.player && !still;
  const quote = !!m.excerpt && !poster;
  const site = m.source ?? (target.platform === 'web' ? hostOf(m.url) : PLATFORM_NAMES[target.platform]);
  return (
    <div className="sd-board-card" data-quote={quote || undefined}>
      {quote ? (
        <p className="sd-board-card__quote">“{m.excerpt}”</p>
      ) : (
        <div className="sd-board-card__media">
          {playing && target.player ? (
            <iframe
              className="sd-board-card__player"
              src={target.player.autoplay ?? target.player.src}
              title={m.title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
            />
          ) : poster ? (
            <img className="sd-board-card__image" src={poster} alt="" draggable={false} loading="lazy" referrerPolicy="no-referrer" />
          ) : (
            <div className="sd-board-card__blank">
              <PlatformMark platform={target.platform} size={26} />
            </div>
          )}
          {!playing && (m.duration || m.views) && <span className="sd-board-card__badge">{m.duration ?? `${m.views} views`}</span>}
          {!still && !playing && (
            <span className="sd-board-card__actions">
              {canPlay && (
                <button type="button" className="sd-board-card__button" aria-label="Play here" title="Play here" data-board-control onClick={onPlay}>
                  <PlayGlyph />
                </button>
              )}
              {canPlay && (
                <button type="button" className="sd-board-card__button" aria-label="Play larger" title="Play larger (double-click)" data-board-control onClick={onFocusPlay}>
                  <ExpandGlyph />
                </button>
              )}
              <button type="button" className="sd-board-card__button" aria-label="Open" title="Open in the browser" data-board-control onClick={() => onOpenLink?.(m.url)}>
                <OpenOutGlyph size={11} />
              </button>
            </span>
          )}
        </div>
      )}
      <div className="sd-board-card__caption">
        <span className="sd-board-card__mark">
          <PlatformMark platform={target.platform} size={14} />
        </span>
        <span className="sd-board-card__title">{quote ? site : m.title}</span>
      </div>
    </div>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
