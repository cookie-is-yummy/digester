import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { drawnLinks, hiddenIds } from '../../boards/collections';
import { inOrder } from '../../boards/edit';
import { childIndex, elementBounds, unionBox } from '../../boards/geometry';
import type { BoardDoc } from '../../boards/types';
import { Menu, MenuDivider, MenuItem } from '../menu/Menu';
import { MoreDotsGlyph } from '../plugins/glyphs';
import { BoardElementView } from './BoardElementView';
import { BoardLinks, type LinkBox } from './BoardLinks';
import './BoardCard.css';

export type BoardCardData = {
  id: string;
  name: string;
  /** The project it's in, if any. */
  project?: string;
  date: string;
  dateTime: string;
};

export type BoardCardProps = {
  board: BoardCardData;
  doc: BoardDoc | undefined;
  onOpen: () => void;
  onRename: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
};

/**
 * A board on the Boards page: what's on it, drawn small and still, then
 * its name, its project and when it was last edited. Pointed at, the card
 * shades and its "…" shows (Rename, Duplicate, Delete).
 */
export function BoardCard({ board, doc, onOpen, onRename, onDuplicate, onDelete }: BoardCardProps) {
  const [menu, setMenu] = useState(false);
  const more = useRef<HTMLButtonElement>(null);
  return (
    <li className="sd-board-card-item" data-open={menu || undefined}>
      <button type="button" className="sd-board-tile__open" aria-label={`Open ${board.name}`} onClick={onOpen} />
      <BoardPicture doc={doc} className="sd-board-tile__preview" />
      <div className="sd-board-tile__foot">
        <span className="sd-board-tile__text">
          <span className="sd-board-tile__name">{board.name}</span>
          <span className="sd-board-tile__meta">
            {board.project && <span className="sd-board-tile__project">{board.project}</span>}
            <time dateTime={board.dateTime}>{board.date}</time>
          </span>
        </span>
        <button
          ref={more}
          type="button"
          className="sd-board-tile__more"
          aria-label={`More for ${board.name}`}
          aria-haspopup="menu"
          aria-expanded={menu}
          data-open={menu || undefined}
          onClick={() => setMenu((m) => !m)}
        >
          <MoreDotsGlyph />
        </button>
        <Menu open={menu} onClose={() => setMenu(false)} anchorRef={more} placement="bottom-end" offset={6} width={150} aria-label={`${board.name} options`}>
          <MenuItem label="Rename" onSelect={onRename} />
          <MenuItem label="Duplicate" onSelect={onDuplicate} />
          <MenuDivider />
          <MenuItem label="Delete" danger onSelect={onDelete} />
        </Menu>
      </div>
    </li>
  );
}

/** A board's picture: what's on it drawn to fit, on the board's dotted ground, or "Empty". Follows the theme. */
export function BoardPicture({ doc, className }: { doc: BoardDoc | undefined; className?: string }) {
  return (
    <div className={['sd-board-ground', className].filter(Boolean).join(' ')} aria-hidden="true">
      {doc && doc.elements.length > 0 ? <BoardPreview doc={doc} /> : <span className="sd-board-tile__empty">Empty</span>}
    </div>
  );
}

/** The preview's height in its own units; its width follows the box it's drawn in (400 on the Boards page's tiles). */
const PREVIEW_H = 230;

/** A board drawn to fit the box it's in (as wide as that box is), with the same views as the canvas, still. */
export const BoardPreview = memo(function BoardPreview({ doc }: { doc: BoardDoc }) {
  const svg = useRef<SVGSVGElement>(null);
  const [aspect, setAspect] = useState(400 / 230);
  useLayoutEffect(() => {
    const box = svg.current?.parentElement;
    if (!box) return;
    const measure = () => box.clientHeight > 0 && setAspect(box.clientWidth / box.clientHeight);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    return () => watch.disconnect();
  }, []);
  const PREVIEW_W = Math.round(PREVIEW_H * aspect);
  const { boxes, sorted, fit, links, index } = useMemo(() => {
    const index = childIndex(doc.elements);
    // What's in a closed collection and comments aren't drawn.
    const hidden = hiddenIds(doc);
    const shown = doc.elements.filter((e) => !hidden.has(e.id) && e.kind !== 'comment');
    const boxes = new Map<string, LinkBox>();
    for (const e of shown) boxes.set(e.id, e.kind === 'group' ? elementBounds(doc, e, index) : { x: e.x, y: e.y, w: e.w, h: e.h, rotation: e.rotation });
    const all = unionBox([...boxes.values()]);
    const pad = 28;
    const s = Math.min(1, (PREVIEW_W - pad * 2) / (all.w || 1), (PREVIEW_H - pad * 2) / (all.h || 1));
    return {
      boxes,
      index,
      links: drawnLinks(doc, hidden),
      sorted: inOrder(shown),
      fit: { s, x: (PREVIEW_W - all.w * s) / 2 - all.x * s, y: (PREVIEW_H - all.h * s) / 2 - all.y * s },
    };
  }, [doc, PREVIEW_W]);
  // Frames first (their sheets), then the ties, then the rest, as the canvas layers them.
  return (
    <svg ref={svg} className="sd-board-preview" viewBox={`0 0 ${PREVIEW_W} ${PREVIEW_H}`} preserveAspectRatio="xMidYMid meet">
      <foreignObject x="0" y="0" width={PREVIEW_W} height={PREVIEW_H}>
        <div className="sd-board-preview__world" style={{ transform: `translate(${fit.x}px, ${fit.y}px) scale(${fit.s})` }}>
          {sorted.filter((e) => e.kind === 'frame').map((e) => <BoardElementView key={e.id} element={e} still />)}
          <BoardLinks links={links} boxes={boxes} still />
          {sorted.filter((e) => e.kind !== 'frame' && e.kind !== 'group').map((e) => (
            <BoardElementView key={e.id} element={e} members={e.kind === 'collection' ? index.get(e.id) : undefined} still />
          ))}
        </div>
      </foreignObject>
    </svg>
  );
});
