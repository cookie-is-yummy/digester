import { memo } from 'react';
import { curveAngle, curvePath, curvePoint, linkCurve, type Box } from '../../boards/geometry';
import type { BoardLink } from '../../boards/types';

export type LinkBox = Box & { rotation?: number };

/** A tie as drawn: ties to what's in a closed collection are bundled onto its stack, with how many. */
export type ShownLink = BoardLink & { count?: number; bundled?: boolean };

/**
 * The ties between elements, in board units, under the cards they join:
 * thin S-curves leaving each element square to the side that faces the
 * other. An arrow, if set, points at `to` (or both ends); a label sits on
 * the curve's middle (`start` points at `from`). Each tie has a wide, invisible line to point at.
 * A bundle (ties into a closed collection) shows how many it stands for,
 * and isn't picked: its ties are, once the collection is open.
 */
export const BoardLinks = memo(function BoardLinks({
  links,
  boxes,
  selected,
  still = false,
  proposed,
}: {
  links: readonly ShownLink[];
  boxes: ReadonlyMap<string, LinkBox>;
  selected?: string | null;
  still?: boolean;
  /** Ties an agent proposes (drawn dashed until accepted). */
  proposed?: ReadonlySet<string>;
}) {
  return (
    <>
      <svg className="sd-board-links" width="1" height="1" overflow="visible" aria-hidden="true">
        {links.map((l) => {
          const a = boxes.get(l.from);
          const b = boxes.get(l.to);
          if (!a || !b) return null;
          const c = linkCurve(l, a, b);
          const d = curvePath(c);
          const on = selected === l.id;
          return (
            <g key={l.id} className="sd-board-link" data-selected={on || undefined} data-bundled={l.bundled || undefined} data-proposed={proposed?.has(l.id) || undefined}>
              {!still && !l.bundled && <path className="sd-board-link__hit" d={d} data-link={l.id} />}
              <path className="sd-board-link__line" d={d} />
              {(l.arrow === 'end' || l.arrow === 'both') && <Arrowhead at={c.to} angle={curveAngle(c, 1)} />}
              {(l.arrow === 'start' || l.arrow === 'both') && <Arrowhead at={c.from} angle={curveAngle(c, 0) + 180} />}
              {!l.label && <circle className="sd-board-link__end" cx={c.from.x} cy={c.from.y} r={2.4} />}
              {!l.label && <circle className="sd-board-link__end" cx={c.to.x} cy={c.to.y} r={2.4} />}
            </g>
          );
        })}
      </svg>
      {links.map((l) => {
        const many = l.bundled && (l.count ?? 1) > 1;
        if (!l.label && !many) return null;
        const a = boxes.get(l.from);
        const b = boxes.get(l.to);
        if (!a || !b) return null;
        const mid = curvePoint(linkCurve(l, a, b), 0.5);
        if (many)
          return (
            <span key={l.id} className="sd-board-link__count" style={{ left: mid.x, top: mid.y }} title={`${l.count} ties`}>
              {l.count}
            </span>
          );
        return (
          <span key={l.id} className="sd-board-link__label" data-link={still ? undefined : l.id} data-selected={selected === l.id || undefined} style={{ left: mid.x, top: mid.y }}>
            {l.label}
          </span>
        );
      })}
    </>
  );
});

function Arrowhead({ at, angle }: { at: { x: number; y: number }; angle: number }) {
  return <path className="sd-board-link__arrow" d="M -9 -5 L 0 0 L -9 5" transform={`translate(${at.x} ${at.y}) rotate(${angle})`} />;
}
