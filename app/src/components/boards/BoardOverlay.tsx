import { corners, curvePath, type Box, type Curve, type Point, type SnapGuide } from '../../boards/geometry';

/*
 * What's drawn over the board at screen scale, so it stays the same size
 * at any zoom: the selection and its handles, the outline of what's under
 * the pointer, the marquee, snapping guides, the dots the link tool joins
 * from, and a tie being drawn. Handles take the pointer; nothing else does.
 */

export type HandleId = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw' | 'rotate';

export type Outline = Box & { rotation?: number };

export type OverlayProps = {
  toScreen: (p: Point) => Point;
  /** The selection: one element (turned with it), or the box round several. */
  selection: Outline | null;
  /** Show the resize handles (and which), and the rotate handle. */
  handles: 'all' | 'width' | 'none';
  rotatable: boolean;
  /** Each selected element's own outline, when several are selected. */
  members: readonly Outline[];
  hover: Outline | null;
  /** A link's end the pointer is over, while drawing one. */
  target: Outline | null;
  marquee: Box | null;
  guides: readonly SnapGuide[];
  /** Where the link tool can start from: the hovered element's four sides. */
  nodes: readonly Point[];
  draft: Curve | null;
};

const HANDLES: readonly [HandleId, number, number][] = [
  ['nw', 0, 0],
  ['n', 0.5, 0],
  ['ne', 1, 0],
  ['e', 1, 0.5],
  ['se', 1, 1],
  ['s', 0.5, 1],
  ['sw', 0, 1],
  ['w', 0, 0.5],
];

function polygon(o: Outline, toScreen: OverlayProps['toScreen']) {
  return corners(o)
    .map(toScreen)
    .map((p) => `${p.x},${p.y}`)
    .join(' ');
}

/** A point on the outline, by its share of the width and height, turned with it. */
function along(o: Outline, fx: number, fy: number): Point {
  const [tl, tr, , bl] = corners(o);
  return { x: tl.x + (tr.x - tl.x) * fx + (bl.x - tl.x) * fy, y: tl.y + (tr.y - tl.y) * fx + (bl.y - tl.y) * fy };
}

const CURSORS: Record<string, string> = { n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', ne: 'nesw-resize', sw: 'nesw-resize', nw: 'nwse-resize', se: 'nwse-resize' };

export function BoardOverlay({ toScreen, selection, handles, rotatable, members, hover, target, marquee, guides, nodes, draft }: OverlayProps) {
  const rect = (b: Box) => {
    const a = toScreen({ x: b.x, y: b.y });
    const z = toScreen({ x: b.x + b.w, y: b.y + b.h });
    return { x: a.x, y: a.y, width: z.x - a.x, height: z.y - a.y };
  };
  const shown = selection ? HANDLES.filter(([id]) => handles === 'all' || (handles === 'width' && (id === 'e' || id === 'w'))) : [];
  const top = selection ? toScreen(along(selection, 0.5, 0)) : null;
  const centre = selection ? toScreen(along(selection, 0.5, 0.5)) : null;
  // The rotate handle sits above the top edge, away from the centre.
  const knob =
    top && centre
      ? (() => {
          const dx = top.x - centre.x;
          const dy = top.y - centre.y;
          const len = Math.hypot(dx, dy) || 1;
          return { x: top.x + (dx / len) * 22, y: top.y + (dy / len) * 22 };
        })()
      : null;
  return (
    <svg className="sd-board-overlay" aria-hidden="true">
      {hover && <polygon className="sd-board-overlay__hover" points={polygon(hover, toScreen)} />}
      {target && <polygon className="sd-board-overlay__target" points={polygon(target, toScreen)} />}
      {members.map((m, i) => (
        <polygon key={i} className="sd-board-overlay__member" points={polygon(m, toScreen)} />
      ))}
      {selection && <polygon className="sd-board-overlay__selection" points={polygon(selection, toScreen)} />}
      {selection && rotatable && top && knob && (
        <>
          <line className="sd-board-overlay__stick" x1={top.x} y1={top.y} x2={knob.x} y2={knob.y} />
          <circle className="sd-board-overlay__knob" cx={knob.x} cy={knob.y} r={4.5} data-handle="rotate" />
        </>
      )}
      {selection &&
        shown.map(([id, fx, fy]) => {
          const p = toScreen(along(selection, fx, fy));
          return <rect key={id} className="sd-board-overlay__handle" x={p.x - 4} y={p.y - 4} width={8} height={8} rx={1.5} data-handle={id} style={{ cursor: CURSORS[id] }} />;
        })}
      {marquee && <rect className="sd-board-overlay__marquee" {...rect(marquee)} />}
      {guides.map((g, i) => {
        const a = toScreen(g.axis === 'x' ? { x: g.at, y: g.from } : { x: g.from, y: g.at });
        const b = toScreen(g.axis === 'x' ? { x: g.at, y: g.to } : { x: g.to, y: g.at });
        return <line key={i} className="sd-board-overlay__guide" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
      })}
      {draft && (
        <path
          className="sd-board-overlay__draft"
          d={curvePath({ from: toScreen(draft.from), c1: toScreen(draft.c1), c2: toScreen(draft.c2), to: toScreen(draft.to) })}
        />
      )}
      {nodes.map((n, i) => {
        const p = toScreen(n);
        return <circle key={i} className="sd-board-overlay__node" cx={p.x} cy={p.y} r={4.5} />;
      })}
    </svg>
  );
}
