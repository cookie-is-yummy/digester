import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { removeOps } from '../../boards/changes';
import { makeElement } from '../../boards/edit';
import type { Point } from '../../boards/geometry';
import { DEFAULT_LINE, paint, SCRIBBLE_WIDTHS, STROKE_WIDTHS } from '../../boards/palette';
import type { BoardDoc, BoardElement, BoardOp, PathElement, PathPoint } from '../../boards/types';
import type { BoardController, BoardGesture } from '../../boards/useBoard';
import { localToWorld, nearestOnPath, pathD, pathFromWorld, reframe, smoothPoint, splitAt, strokeFromWorld, toLocal, worldToLocal, type StrokePoint } from '../../boards/vector';
import { HintButton } from '../tooltip/HintButton';
import { ColourPopover } from './BoardColour';
import { SmoothGlyph } from './glyphs';
import type { BoardToolId } from './tools';
import './DrawTools.css';

/*
 * The drawing tools: scribble (freehand, plain or smoothed), the pen
 * (click for a corner, drag for a curve; click the first point to close,
 * Enter, Escape or the last point again to stop) and editing a path's
 * points (the node tool, or a double-click on a path): drag points and
 * their handles (a handle's partner turns with it; Alt breaks them),
 * click the line to add a point, double-click a point to make it a
 * corner or smooth, Delete to take points out. The canvas hands each
 * pointer event and key here first; what's drawn is at screen scale.
 * Each tool's colour and width are remembered on this device.
 */

export type Ink = { colour: string; width: number; smooth: boolean };
type Inks = { pen: Ink; scribble: Ink };

const INK_KEY = 'sd.boards.ink.v1';
const DEFAULT_INKS: Inks = { pen: { colour: DEFAULT_LINE, width: 2, smooth: false }, scribble: { colour: DEFAULT_LINE, width: 4, smooth: true } };

function loadInks(): Inks {
  try {
    const raw = localStorage.getItem(INK_KEY);
    if (raw) {
      const v = JSON.parse(raw) as Partial<Inks>;
      return { pen: { ...DEFAULT_INKS.pen, ...v.pen }, scribble: { ...DEFAULT_INKS.scribble, ...v.scribble } };
    }
  } catch {
    // Not kept (a private window): the defaults.
  }
  return DEFAULT_INKS;
}

type DrawDrag =
  | { type: 'scribble'; points: StrokePoint[]; gesture: BoardGesture; base: BoardDoc; made: BoardElement | null }
  | { type: 'pen'; index: number; start: Point; moved: boolean }
  | { type: 'node'; mode: 'point' | 'in' | 'out'; index: number; start: Point; el: PathElement; local: PathPoint[]; selected: number[]; gesture: BoardGesture; moved: boolean; inserted: boolean };

/** With Shift, a point lies straight across, up or down, or at 45°, from the one before. */
function snapAngle(from: Point, p: Point): Point {
  const dx = p.x - from.x;
  const dy = p.y - from.y;
  const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  const len = Math.hypot(dx, dy);
  return { x: from.x + Math.cos(angle) * len, y: from.y + Math.sin(angle) * len };
}

/** A path's points changed in its own frame: its new box and points, as one patch. */
function patchPath(el: PathElement, local: readonly PathPoint[]): BoardOp {
  const r = reframe(el, local, el.closed);
  return { op: 'patch', elements: [{ id: el.id, set: { x: r.x, y: r.y, w: r.w, h: r.h, points: r.points } }] };
}

export type DrawDeps = {
  board: BoardController;
  doc: BoardDoc | null;
  tool: BoardToolId;
  /** Screen pixels per board unit. */
  K: number;
  toScreen: (p: Point) => Point;
  selection: readonly string[];
  select: (ids: string[]) => void;
  setTool: (t: BoardToolId) => void;
  root: RefObject<HTMLDivElement | null>;
};

export function useDrawTools({ board, doc, tool, K, toScreen, selection, select, setTool, root }: DrawDeps) {
  const [inks, setInks] = useState<Inks>(loadInks);
  // A path being drawn with the pen, on the board, and where the pointer is (for the next segment).
  const [pen, setPen] = useState<PathPoint[]>([]);
  const [penAt, setPenAt] = useState<Point | null>(null);
  // The path whose points are being edited, and the points picked.
  const [nodes, setNodes] = useState<{ id: string; selected: number[] } | null>(null);
  const drag = useRef<DrawDrag | null>(null);
  const penRef = useRef(pen);
  penRef.current = pen;

  const setInk = useCallback((which: keyof Inks, ink: Partial<Ink>) => {
    setInks((prev) => {
      const next = { ...prev, [which]: { ...prev[which], ...ink } };
      try {
        localStorage.setItem(INK_KEY, JSON.stringify(next));
      } catch {
        // Kept for this visit only.
      }
      return next;
    });
  }, []);

  const finishPen = useCallback(
    (closed: boolean, toSelect: boolean) => {
      const pts = penRef.current;
      setPen([]);
      setPenAt(null);
      if (!doc || pts.length < 2) return;
      const e = makeElement(doc, { kind: 'path', ...pathFromWorld(pts, closed), closed, style: { stroke: inks.pen.colour, strokeWidth: inks.pen.width } });
      board.commit([{ op: 'put', elements: [e] }]);
      if (toSelect) {
        select([e.id]);
        setTool('select');
      }
    },
    [doc, board, inks.pen, select, setTool],
  );

  // Leaving the pen keeps what was drawn; leaving a path stops editing its points.
  useEffect(() => {
    if (tool !== 'pen' && penRef.current.length) finishPen(false, false);
  }, [tool, finishPen]);
  useEffect(() => {
    if (!nodes) return;
    const el = doc?.elements.find((e) => e.id === nodes.id);
    if (!el || el.kind !== 'path' || selection.length !== 1 || selection[0] !== nodes.id) setNodes(null);
  }, [nodes, selection, doc]);

  const stroke = (g: Extract<DrawDrag, { type: 'scribble' }>): BoardElement => {
    const ink = inks.scribble;
    const shape = strokeFromWorld(g.points, ink.width);
    if (g.made) return { ...g.made, ...shape } as BoardElement;
    return makeElement(g.base, { kind: 'stroke', ...shape, smoothing: ink.smooth ? 0.5 : 0, style: { stroke: ink.colour, strokeWidth: ink.width } });
  };

  const editing = nodes && doc ? doc.elements.find((e): e is PathElement => e.id === nodes.id && e.kind === 'path') : undefined;

  /** A press on the board. True when it was the drawing tools'. */
  const down = (ev: React.PointerEvent, p: Point, target: HTMLElement): boolean => {
    if (!doc) return false;
    if (tool === 'scribble') {
      drag.current = { type: 'scribble', points: [ev.pointerType === 'pen' ? [p.x, p.y, ev.pressure] : [p.x, p.y]], gesture: board.begin(), base: doc, made: null };
      return true;
    }
    if (tool === 'pen') {
      const pts = penRef.current;
      const near = (q: Point) => Math.hypot((q.x - p.x) * K, (q.y - p.y) * K) < 9;
      if (pts.length >= 2 && near(pts[0])) finishPen(true, true);
      else if (pts.length >= 1 && near(pts[pts.length - 1])) finishPen(false, true);
      else {
        const at = ev.shiftKey && pts.length ? snapAngle(pts[pts.length - 1], p) : p;
        setPen([...pts, { x: at.x, y: at.y }]);
        drag.current = { type: 'pen', index: pts.length, start: at, moved: false };
      }
      return true;
    }
    if (editing && nodes) {
      const local = toLocal(editing.points, editing.w, editing.h);
      const hit = target.closest('[data-node]')?.getAttribute('data-node');
      if (hit) {
        const [mode, at] = hit.split(':') as ['point' | 'in' | 'out', string];
        const index = Number(at);
        let picked = nodes.selected;
        if (mode === 'point') {
          picked = ev.shiftKey ? (picked.includes(index) ? picked.filter((i) => i !== index) : [...picked, index]) : picked.includes(index) ? picked : [index];
          setNodes({ id: editing.id, selected: picked });
        }
        drag.current = { type: 'node', mode, index, start: worldToLocal(editing, p), el: editing, local, selected: picked, gesture: board.begin(), moved: false, inserted: false };
        return true;
      }
      if (target.closest('[data-el]')?.getAttribute('data-el') === editing.id) {
        // On the line: a new point there, held to be dragged.
        const q = worldToLocal(editing, p);
        const near = nearestOnPath(local, editing.closed, q);
        if (near.seg >= 0 && near.d * K < 12) {
          const next = splitAt(local, editing.closed, near.seg, Math.min(0.98, Math.max(0.02, near.t)));
          const index = near.seg + 1;
          const gesture = board.begin();
          gesture.update([patchPath(editing, next)]);
          setNodes({ id: editing.id, selected: [index] });
          drag.current = { type: 'node', mode: 'point', index, start: q, el: editing, local: next, selected: [index], gesture, moved: false, inserted: true };
        } else setNodes({ id: editing.id, selected: [] });
        return true;
      }
      setNodes(null);
      if (tool !== 'node') return false;
    }
    if (tool === 'node') {
      const id = target.closest('[data-el]')?.getAttribute('data-el');
      const e = id ? doc.elements.find((x) => x.id === id) : undefined;
      if (e?.kind === 'path') {
        select([e.id]);
        setNodes({ id: e.id, selected: [] });
      } else select([]);
      return true;
    }
    return false;
  };

  /** The pointer moving. True when it was the drawing tools'. */
  const move = (ev: React.PointerEvent, p: Point): boolean => {
    const g = drag.current;
    if (!g) {
      const pts = penRef.current;
      if (tool === 'pen' && pts.length) setPenAt(ev.shiftKey ? snapAngle(pts[pts.length - 1], p) : p);
      return false;
    }
    switch (g.type) {
      case 'scribble': {
        const last = g.points[g.points.length - 1];
        if (Math.hypot((p.x - last[0]) * K, (p.y - last[1]) * K) < 1.5) return true;
        g.points.push(ev.pointerType === 'pen' ? [p.x, p.y, ev.pressure] : [p.x, p.y]);
        const e = stroke(g);
        g.made ??= e;
        g.gesture.update([{ op: 'put', elements: [e] }]);
        return true;
      }
      case 'pen': {
        // Shift keeps a handle straight across, up or down, or at 45°.
        const h = ev.shiftKey ? snapAngle(g.start, p) : p;
        const dx = h.x - g.start.x;
        const dy = h.y - g.start.y;
        if (!g.moved && Math.hypot(dx * K, dy * K) < 3) return true;
        g.moved = true;
        // Dragging pulls out the point's handles, both ways (Alt: only the way out, a corner coming in).
        setPen((pts) => pts.map((q, i) => (i === g.index ? { x: q.x, y: q.y, out: { x: dx, y: dy }, ...(ev.altKey ? {} : { in: { x: -dx, y: -dy } }) } : q)));
        setPenAt(null);
        return true;
      }
      case 'node': {
        const q = worldToLocal(g.el, p);
        const dx = q.x - g.start.x;
        const dy = q.y - g.start.y;
        if (!g.moved && Math.hypot(dx * K, dy * K) < 2) return true;
        g.moved = true;
        const next = g.local.map((pt) => ({ ...pt }));
        if (g.mode === 'point') {
          for (const i of g.selected) next[i] = { ...next[i], x: g.local[i].x + dx, y: g.local[i].y + dy };
        } else {
          const pt = g.local[g.index];
          const h = { x: q.x - pt.x, y: q.y - pt.y };
          const other = g.mode === 'in' ? 'out' : 'in';
          const partner = pt[other];
          const moved: PathPoint = { ...pt, [g.mode]: h };
          if (partner && !ev.altKey) {
            const len = Math.hypot(partner.x, partner.y);
            const hl = Math.hypot(h.x, h.y) || 1;
            moved[other] = { x: (-h.x / hl) * len, y: (-h.y / hl) * len };
          }
          next[g.index] = moved;
        }
        g.gesture.update([patchPath(g.el, next)]);
        return true;
      }
    }
  };

  /** The pointer let go. True when it was the drawing tools'. */
  const up = (): boolean => {
    const g = drag.current;
    if (!g) return false;
    drag.current = null;
    if (g.type === 'scribble') {
      // A click is a dot.
      if (!g.made) g.points.push([g.points[0][0] + 0.01, g.points[0][1]]);
      const e = g.made ? board.read()?.elements.find((x) => x.id === g.made!.id) : stroke(g);
      if (e) g.gesture.commit([{ op: 'put', elements: [e] }]);
      else g.gesture.cancel();
    } else if (g.type === 'node') {
      const e = board.read()?.elements.find((x) => x.id === g.el.id);
      if ((g.moved || g.inserted) && e?.kind === 'path') g.gesture.commit([{ op: 'patch', elements: [{ id: e.id, set: { x: e.x, y: e.y, w: e.w, h: e.h, points: e.points } }] }]);
      else g.gesture.cancel();
    }
    return true;
  };

  /** A double-click: into a path's points, or a point made a corner or smooth. True when it was the drawing tools'. */
  const doubleClick = (target: HTMLElement): boolean => {
    if (!doc || (tool !== 'select' && tool !== 'node')) return false;
    const hit = target.closest('[data-node]')?.getAttribute('data-node');
    if (editing && hit?.startsWith('point:')) {
      const i = Number(hit.slice(6));
      const local = toLocal(editing.points, editing.w, editing.h);
      const p = local[i];
      local[i] = p.in || p.out ? { x: p.x, y: p.y } : smoothPoint(local, editing.closed, i);
      board.commit([patchPath(editing, local)]);
      return true;
    }
    const id = target.closest('[data-el]')?.getAttribute('data-el');
    const e = id ? doc.elements.find((x) => x.id === id) : undefined;
    if (e?.kind === 'path') {
      select([e.id]);
      setNodes({ id: e.id, selected: [] });
      return true;
    }
    return false;
  };

  /** A key. True when it was the drawing tools'. */
  const key = (e: KeyboardEvent): boolean => {
    if (penRef.current.length) {
      if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        finishPen(false, true);
        return true;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        setPen((pts) => pts.slice(0, -1));
        return true;
      }
    }
    if (editing && nodes) {
      if (e.key === 'Escape' || e.key === 'Enter') {
        setNodes(null);
        return true;
      }
      if ((e.key === 'Backspace' || e.key === 'Delete') && nodes.selected.length && doc) {
        e.preventDefault();
        const left = toLocal(editing.points, editing.w, editing.h).filter((_, i) => !nodes.selected.includes(i));
        if (left.length < 2) {
          board.commit(removeOps(doc, [editing.id]));
          select([]);
        } else {
          board.commit([patchPath({ ...editing, closed: editing.closed && left.length > 2 }, left)]);
          setNodes({ id: editing.id, selected: [] });
        }
        return true;
      }
    }
    if (e.key === 'Enter' && selection.length === 1 && doc?.elements.find((x) => x.id === selection[0])?.kind === 'path') {
      e.preventDefault();
      setNodes({ id: selection[0], selected: [] });
      return true;
    }
    return false;
  };
  const keyRef = useRef(key);
  keyRef.current = key;

  // ——— Drawn at screen scale ———
  let layer: ReactNode = null;
  if (pen.length) {
    const screen = pen.map((p) => ({ ...toScreen(p), ...(p.in ? { in: { x: p.in.x * K, y: p.in.y * K } } : {}), ...(p.out ? { out: { x: p.out.x * K, y: p.out.y * K } } : {}) }));
    const last = screen[screen.length - 1];
    const at = penAt ? toScreen(penAt) : null;
    const closing = !!at && pen.length >= 2 && Math.hypot(at.x - screen[0].x, at.y - screen[0].y) < 9;
    const next = at ? pathD([last, closing ? screen[0] : at], false) : '';
    layer = (
      <svg className="sd-board-pen" aria-hidden="true">
        <path d={pathD(screen, false)} className="sd-board-pen__path" style={{ stroke: paint(inks.pen.colour), strokeWidth: inks.pen.width * K }} />
        {next && <path d={next} className="sd-board-pen__next" />}
        {(last.in || last.out) && (
          <g className="sd-board-nodes__handles">
            {last.in && <line x1={last.x} y1={last.y} x2={last.x + last.in.x} y2={last.y + last.in.y} />}
            {last.out && <line x1={last.x} y1={last.y} x2={last.x + last.out.x} y2={last.y + last.out.y} />}
            {last.in && <circle cx={last.x + last.in.x} cy={last.y + last.in.y} r={3} />}
            {last.out && <circle cx={last.x + last.out.x} cy={last.y + last.out.y} r={3} />}
          </g>
        )}
        {screen.map((p, i) => (
          <rect key={i} className="sd-board-nodes__point" data-first={(i === 0 && closing) || undefined} x={p.x - 3.5} y={p.y - 3.5} width={7} height={7} rx={1.5} />
        ))}
      </svg>
    );
  } else if (editing && nodes) {
    const local = toLocal(editing.points, editing.w, editing.h);
    const at = (q: Point) => toScreen(localToWorld(editing, q));
    const outline = local.map((q) => {
      const s = at(q);
      const rel = (h?: Point) => (h ? { x: at({ x: q.x + h.x, y: q.y + h.y }).x - s.x, y: at({ x: q.x + h.x, y: q.y + h.y }).y - s.y } : undefined);
      return { ...s, in: rel(q.in), out: rel(q.out) };
    });
    layer = (
      <svg className="sd-board-nodes" aria-label="Path points">
        <path d={pathD(outline, editing.closed)} className="sd-board-nodes__outline" />
        {nodes.selected.map((i) => {
          const p = outline[i];
          if (!p) return null;
          return (
            <g key={`h${i}`} className="sd-board-nodes__handles">
              {(['in', 'out'] as const).map((side) => {
                const h = p[side];
                return h ? (
                  <g key={side}>
                    <line x1={p.x} y1={p.y} x2={p.x + h.x} y2={p.y + h.y} />
                    <circle data-node={`${side}:${i}`} cx={p.x + h.x} cy={p.y + h.y} r={4} />
                  </g>
                ) : null;
              })}
            </g>
          );
        })}
        {outline.map((p, i) => (
          <rect key={i} className="sd-board-nodes__point" data-node={`point:${i}`} data-on={nodes.selected.includes(i) || undefined} data-smooth={p.in || p.out ? '' : undefined} x={p.x - 4} y={p.y - 4} width={8} height={8} rx={p.in || p.out ? 4 : 1.5} />
        ))}
      </svg>
    );
  }

  const inkBar = tool === 'pen' || tool === 'scribble' ? <InkBar which={tool} ink={inks[tool]} onInk={(ink) => setInk(tool, ink)} root={root} /> : null;

  return { down, move, up, doubleClick, keyRef, layer, inkBar, drawing: pen.length > 0, editingPoints: !!editing };
}

/** A drawing tool's colour, width and (for scribble) smoothing, beside its button in the toolbar. */
function InkBar({ which, ink, onInk, root }: { which: 'pen' | 'scribble'; ink: Ink; onInk: (ink: Partial<Ink>) => void; root: RefObject<HTMLDivElement | null> }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const [open, setOpen] = useState(false);
  const colourRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const r = root.current;
    const b = r?.querySelector(`[data-tool-group="${which}"]`);
    const tools = r?.querySelector('.sd-board-tools');
    if (!r || !b || !tools) return;
    const rr = r.getBoundingClientRect();
    const br = b.getBoundingClientRect();
    setAt({ x: tools.getBoundingClientRect().right - rr.left + 10, y: br.top + br.height / 2 - rr.top });
  }, [which, root]);
  if (!at) return null;
  const widths = which === 'pen' ? STROKE_WIDTHS : SCRIBBLE_WIDTHS;
  return (
    <div className="sd-ink" role="toolbar" aria-label={which === 'pen' ? 'Pen' : 'Scribble'} style={{ left: at.x, top: at.y }} data-board-control>
      <button ref={colourRef} type="button" className="sd-ink__button" aria-label="Colour" title="Colour" aria-haspopup="dialog" aria-expanded={open} data-open={open || undefined} onClick={() => setOpen((o) => !o)}>
        <span className="sd-ink__dot" style={{ background: paint(ink.colour) }} />
      </button>
      <span className="sd-ink__rule" aria-hidden="true" />
      <span className="sd-ink__widths" role="radiogroup" aria-label="Thickness">
        {widths.map((w) => (
          <button key={w} type="button" role="radio" aria-checked={ink.width === w} aria-label={`${w}`} title={`${w}`} className="sd-ink__width" data-on={ink.width === w || undefined} onClick={() => onInk({ width: w })}>
            <span style={{ width: Math.max(2, Math.min(w, 12)), height: Math.max(2, Math.min(w, 12)), background: paint(ink.colour) }} />
          </button>
        ))}
      </span>
      {which === 'scribble' && (
        <>
          <span className="sd-ink__rule" aria-hidden="true" />
          <HintButton label={ink.smooth ? 'Smoothing on' : 'Smoothing off: as drawn'} placement="above" className="sd-ink__button" aria-pressed={ink.smooth} data-on={ink.smooth || undefined} onClick={() => onInk({ smooth: !ink.smooth })}>
            <SmoothGlyph />
          </HintButton>
        </>
      )}
      <ColourPopover open={open} anchorRef={colourRef} onClose={() => setOpen(false)} label="Colour" value={ink.colour} onPreview={() => undefined} onPick={(v) => onInk({ colour: v })} />
    </div>
  );
}
