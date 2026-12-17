import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { applyOps, newBoardId, removeOps, withDescendants } from '../../boards/changes';
import {
  adoptIntoFrame,
  copyOf,
  groupOps,
  inOrder,
  layerOps,
  makeElement,
  moveOps,
  outermost,
  pasteOps,
  refileOps,
  selectable,
  selectionBox,
  ungroupOps,
  type BoardClip,
  type LayerMove,
} from '../../boards/edit';
import {
  boxesMeet,
  centre,
  corners,
  childIndex,
  curveBetween,
  curvePoint,
  elementBounds,
  facingSides,
  linkCurve,
  rotate,
  sideAnchor,
  SIDES,
  snapBox,
  unionBox,
  type Box,
  type Curve,
  type Point,
  type SnapGuide,
} from '../../boards/geometry';
import type { BoardDoc, BoardElement, BoardLink, BoardMedia, BoardOp, ElementPatch, ShapeKind } from '../../boards/types';
import { ARROW_STEPS } from '../../boards/types';
import type { BoardController, BoardGesture } from '../../boards/useBoard';
import { embedTarget, parseUrl } from '../embed/platforms';
import { Menu, MenuDivider, MenuItem, MenuOption } from '../menu/Menu';
import { scaled } from '../../styles/scale';
import { DEFAULT_BORDER, DEFAULT_FILL, DEFAULT_FONT_SIZE, DEFAULT_LINE } from '../../boards/palette';
import { BoardElementView, measureText } from './BoardElementView';
import { useDrawTools } from './useDrawTools';
import { useComments } from './useComments';
import { afterRefile, canCollect, canTurnIntoCollection, closeOps, collectOps, groupToCollectionOps, drawnLinks, hiddenIds, openOps, shownAs, STACK, takeOutOps, uncollectOps } from '../../boards/collections';
import { BoardLinks, type LinkBox } from './BoardLinks';
import { BoardOverlay, type HandleId, type Outline } from './BoardOverlay';
import { BoardStyleBar } from './BoardStyleBar';
import { BoardToolbar } from './BoardToolbar';
import { HintButton } from '../tooltip/HintButton';
import { canTidy, clearOf, hasTies, tiedTo, tidyOps } from '../../boards/ties';
import { ArrowEndGlyph, ChevronGlyph, CollectionGlyph, LabelGlyph, MagnetGlyph, SelectTiedGlyph, TidyGlyph, TrashGlyph } from './glyphs';
import { groupOf, toolForKey, type BoardToolId } from './tools';
import { AnimatePresence } from 'motion/react';
import type { EmbedItem } from '../embed/types';
import { BoardPrompt } from './BoardPrompt';
import { BoardFind } from './BoardFind';
import { EMPTY_FIND, findFacets, findOn, isFinding, type FindQuery } from '../../boards/find';
import { BoardResults, MEDIA_DRAG, readMediaDrag, type ResultsPlace } from './BoardResults';
import { useBoardAgent, type BoardAgents, type BoardPromptOptions } from './useBoardAgent';
import { compileProposal } from '../../boards/proposals';
import { nameOf, readBoard } from '../../boards/reading';
import { BoardAnswerCard, BoardProposalCard, type CiteChip } from './BoardAgentPanel';
import './BoardCanvas.css';

/*
 * A board, open: the canvas and its tools (A-010). Board units are
 * pixels at 100%; the camera maps them to the screen (`cam`: where board
 * 0,0 is on screen, and the zoom). Every edit is a change through the
 * board's controller (useBoard), so it shows at once, is kept, and can be
 * undone; drags and resizes show as they go and are kept as one change.
 *
 * The top bar slides in when the pointer nears the top edge (or stays,
 * when pinned with ⌘.), so the board has the whole window.
 */

export type BoardCanvasProps = {
  board: BoardController;
  title: string;
  /** What's before the title in the top bar: the project and its parents, each opening it. */
  trail: readonly { id: string; name: string; onOpen: () => void }[];
  onRename: (title: string) => void;
  /** Opens a link in the in-app browser. */
  onOpenLink: (url: string) => void;
  /** A short note for the person (a toast). */
  onNotice: (message: string) => void;
  /** Room at the left of the top bar for the app's own buttons (sidebar toggle, back). */
  topInset?: number;
  /** At the right of the top bar: the side browser's toggle. */
  end?: ReactNode;
  /** The router and the agents it hands the prompt to. Without them there's no prompt. */
  agents?: BoardAgents;
  /** What a link dropped or pasted on the board is (its title and picture), from its site, as a share would have; null if it can't say. */
  describeLink?: (url: string) => Promise<Partial<Pick<BoardMedia, 'title' | 'image' | 'duration'>> | null>;
  /** The prompt box (with the model and Auto pickers), given what to do with what's sent. */
  renderComposer?: (submit: (text: string, options?: BoardPromptOptions) => void) => ReactNode;
};

/** What the pointer can be over that keeps the top bar down: things on the board and the board's own controls. */
const OVER_SOMETHING = '.sd-board-el, .sd-board-frame-title, .sd-board-label, .sd-board-linkbar, .sd-board-label-edit, [data-handle], [data-link], [data-comment], [data-board-control]';

const PLACE_KEY = 'sd.board.results';
function storedPlace(): ResultsPlace {
  try {
    return localStorage.getItem(PLACE_KEY) === 'strip' ? 'strip' : 'top';
  } catch {
    return 'top';
  }
}

/** A media card's size on the board, by the shape of what it shows. */
function mediaSize(url: string): { w: number; h: number } {
  const shape = embedTarget(url).shape;
  return shape === 'portrait' ? { w: 210, h: 360 } : shape === 'article' ? { w: 320, h: 260 } : { w: 320, h: 240 };
}

type Camera = { x: number; y: number; z: number };

type Drag =
  | { type: 'pan'; start: Point; cam: Camera }
  | { type: 'marquee'; start: Point; base: string[]; additive: boolean; frame?: string }
  | { type: 'move'; start: Point; ids: string[]; gesture: BoardGesture; base: BoardDoc; moved: boolean; clickSelect?: string }
  | { type: 'resize'; handle: Exclude<HandleId, 'rotate'>; ids: string[]; gesture: BoardGesture; base: BoardDoc }
  | { type: 'rotate'; id: string; gesture: BoardGesture; base: BoardDoc; start: number; rotation: number }
  | { type: 'create'; tool: 'frame' | 'text' | `shape:${ShapeKind}`; start: Point; gesture: BoardGesture; base: BoardDoc; id: string | null }
  | { type: 'link'; from: string; to: Point; target: string | null };

/** `h0`: the element's height when editing began (each keystroke restates the edit from there). */
type Editing = { id: string; gesture: BoardGesture; created: boolean; original: string; h0: number };
type MenuAt = { x: number; y: number; kind: 'selection' | 'canvas' | 'link' };
type LabelEdit = { kind: 'element' | 'frame' | 'link'; id: string; value: string; at: Point };

/** How much taller than its words a shape must be for them to sit inside its outline. */
/**
 * After a style change: text boxes it touched fit their words again, and
 * shapes grow to keep theirs inside (as typing does; see onText).
 */
function fitOps(after: BoardDoc, ops: readonly BoardOp[]): BoardOp[] {
  const ids = new Set(ops.flatMap((o) => (o.op === 'patch' ? (o.elements ?? []).map((p) => p.id) : [])));
  const fits = after.elements.flatMap((e) => {
    if (!ids.has(e.id)) return [];
    if (e.kind === 'text') {
      const h = Math.max(32, Math.ceil(measureText(e.text, e.w - 26, e.style, 1.42) + 18));
      return h === e.h ? [] : [{ id: e.id, set: { h } }];
    }
    if (e.kind === 'shape' && e.shape !== 'line' && e.shape !== 'arrow' && e.text) {
      const h = Math.ceil((measureText(e.text, e.w - 28, e.style, 1.35) + 20) * SHAPE_ROOM[e.shape]);
      return h > e.h ? [{ id: e.id, set: { h } }] : [];
    }
    return [];
  });
  return fits.length ? [{ op: 'patch', elements: fits }] : [];
}

const SHAPE_ROOM: Record<ShapeKind, number> = { rect: 1, ellipse: 1.42, triangle: 2, diamond: 2, line: 1, arrow: 1 };
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 4;
const MIN_SIZE = 8;
const CLIP_MARK = 'sd-board-clip:';
const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');
const mod = (e: { metaKey: boolean; ctrlKey: boolean }) => e.metaKey || e.ctrlKey;
/** What a click (rather than a drag) makes, in board units. */
const SHAPE_SIZE: Record<ShapeKind, [number, number]> = { rect: [180, 120], ellipse: [160, 120], triangle: [160, 130], diamond: [170, 130], line: [160, 0], arrow: [160, 0] };
const DEFAULT_SIZE = (tool: string): [number, number] => (tool === 'frame' ? [480, 320] : tool === 'text' ? [260, 40] : SHAPE_SIZE[tool.slice(6) as ShapeKind]);

export function BoardCanvas({ board, title, trail, onRename, onOpenLink, onNotice, topInset = 0, end, agents, renderComposer, describeLink }: BoardCanvasProps) {
  const agent = useBoardAgent(agents);
  // Where the view was when the prompt was sent: a proposal's note with nothing to sit beside goes there.
  const promptAt = useRef<Point>({ x: 0, y: 0 });
  const proposing = agent.state.status === 'proposal' ? agent.state : null;
  // An agent's proposal, shown on the board (marked) until it's accepted or dismissed; nothing can be edited meanwhile.
  const proposal = useMemo(() => (proposing && board.doc ? compileProposal(board.doc, proposing.form, { inView: promptAt.current }) : null), [proposing, board.doc]);
  const doc = proposal ? proposal.shown : board.doc;
  const previewing = !!proposal;
  const root = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1000, h: 700 });
  const [ui] = useState(() => scaled(1));
  const [cam, setCam] = useState<Camera>({ x: 0, y: 0, z: 1 });
  const camRef = useRef(cam);
  camRef.current = cam;
  const K = cam.z * ui;

  const [tool, setToolState] = useState<BoardToolId>('select');
  const [shown, setShown] = useState<Record<string, BoardToolId>>({});
  const [selection, setSelection] = useState<string[]>([]);
  const [selectedLink, setSelectedLink] = useState<string | null>(null);
  const [entered, setEntered] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [labelFor, setLabelFor] = useState<string | null>(null);
  const [marquee, setMarquee] = useState<Box | null>(null);
  const [guides, setGuides] = useState<SnapGuide[]>([]);
  const [draft, setDraft] = useState<{ from: string; to: Point; target: string | null } | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [focusPlay, setFocusPlay] = useState<string | null>(null);
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const [zoomMenu, setZoomMenu] = useState(false);
  const [labelEdit, setLabelEdit] = useState<LabelEdit | null>(null);
  const [pinned, setPinned] = useState(false);
  const [renamingTitle, setRenamingTitle] = useState(false);
  const [nearTop, setNearTop] = useState(false);
  /** Something is full screen (a player's own button): the top bar isn't brought down over it. */
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const onChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  const [nearBottom, setNearBottom] = useState(false);
  // The thing an answer's chip is pointing at.
  const [citeHover, setCiteHover] = useState<string | null>(null);
  const [resultsPlace, setResultsPlace] = useState<ResultsPlace>(storedPlace);
  const dock = useRef<HTMLDivElement>(null);
  // Find on the board: closed (null), or what's being looked for; which hit the view is on; a nudge to refocus its box.
  const [find, setFind] = useState<FindQuery | null>(null);
  const [findAt, setFindAt] = useState(-1);
  const [findFocus, setFindFocus] = useState(0);
  const [minimap, setMinimap] = useState(false);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<Drag | null>(null);
  const space = useRef(false);
  const clip = useRef<BoardClip | null>(null);
  const pointer = useRef<Point>({ x: 0, y: 0 });
  const menuAnchor = useRef<HTMLSpanElement>(null);
  const zoomButton = useRef<HTMLButtonElement>(null);
  const labelTimer = useRef<number | null>(null);
  const fitted = useRef(false);

  const setTool = useCallback((t: BoardToolId) => {
    setToolState(t);
    setShown((s) => ({ ...s, [groupOf(t).id]: t }));
    if (t !== 'select') setSelectedLink(null);
  }, []);

  // ——— Lookups ———
  const view = useMemo(() => {
    const elements = doc?.elements ?? [];
    const els = new Map(elements.map((e) => [e.id, e]));
    const index = childIndex(elements);
    // The frame each element is drawn inside (through any groups), or null.
    const frameOf = new Map<string, string | null>();
    for (const e of elements) {
      let p = e.parentId ? els.get(e.parentId) : undefined;
      while (p && p.kind !== 'frame') p = p.parentId ? els.get(p.parentId) : undefined;
      frameOf.set(e.id, p?.id ?? null);
    }
    const boxes = new Map<string, LinkBox>();
    for (const e of elements) boxes.set(e.id, e.kind === 'group' ? elementBounds({ elements }, e, index) : { x: e.x, y: e.y, w: e.w, h: e.h, rotation: e.rotation });
    // What's in a closed collection isn't drawn; ties to it are drawn to the stack.
    const hidden = hiddenIds({ elements });
    const links = doc ? drawnLinks(doc, hidden) : [];
    return { els, index, frameOf, boxes, sorted: inOrder(elements), hidden, links };
  }, [doc]);

  const outline = useCallback(
    (id: string): Outline | null => {
      const e = view.els.get(id);
      // What's in a closed collection isn't drawn, so has no outline.
      if (!e || view.hidden.has(id)) return null;
      return e.kind === 'group' ? elementBounds({ elements: doc?.elements ?? [] }, e, view.index) : { x: e.x, y: e.y, w: e.w, h: e.h, rotation: e.rotation };
    },
    [view, doc],
  );

  // ——— Camera ———
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const toWorld = useCallback(
    (clientX: number, clientY: number): Point => {
      const r = root.current!.getBoundingClientRect();
      const c = camRef.current;
      const k = c.z * ui;
      return { x: (clientX - r.left - c.x) / k, y: (clientY - r.top - c.y) / k };
    },
    [ui],
  );
  const toScreen = useCallback((p: Point): Point => ({ x: p.x * K + cam.x, y: p.y * K + cam.y }), [K, cam.x, cam.y]);

  const zoomAt = useCallback(
    (z: number, at: Point = { x: size.w / 2, y: size.h / 2 }) => {
      setCam((c) => {
        const nz = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
        const wx = (at.x - c.x) / (c.z * ui);
        const wy = (at.y - c.y) / (c.z * ui);
        return { z: nz, x: at.x - wx * nz * ui, y: at.y - wy * nz * ui };
      });
    },
    [size, ui],
  );

  const fitTo = useCallback(
    (box: Box | null, maxZoom = 1) => {
      if (!box || box.w <= 0 || size.w < 50) {
        setCam({ x: size.w / 2, y: size.h / 2, z: 1 });
        return;
      }
      const padX = 120;
      const padY = 110;
      const z = Math.min(maxZoom, Math.max(MIN_ZOOM, Math.min((size.w - padX * 2) / (box.w * ui), (size.h - padY * 2) / (box.h * ui))));
      const k = z * ui;
      setCam({ z, x: size.w / 2 - (box.x + box.w / 2) * k + 24, y: size.h / 2 - (box.y + box.h / 2) * k });
    },
    [size, ui],
  );

  // Everything drawn (not what's hidden in a closed collection).
  const allBox = useCallback(() => {
    const shown = [...view.boxes].filter(([id]) => !view.hidden.has(id)).map(([, b]) => b);
    return shown.length ? unionBox(shown) : null;
  }, [view]);

  useEffect(() => {
    if (!doc || fitted.current || size.w < 50) return;
    fitted.current = true;
    fitTo(allBox());
  }, [doc, size, fitTo, allBox]);

  // Wheel: pinch or ⌘/Ctrl to zoom at the pointer; otherwise pan, as trackpads expect.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement).closest('.sd-board-focus, .sd-board-minimap, .sd-board-results, .sd-board-sheet')) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        const c = camRef.current;
        zoomAt(c.z * Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0105)), { x: e.clientX - r.left, y: e.clientY - r.top });
      } else {
        const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
        const dy = e.shiftKey && !e.deltaX ? 0 : e.deltaY;
        setCam((c) => ({ ...c, x: c.x - dx, y: c.y - dy }));
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  // ——— Selection helpers ———
  const select = useCallback((ids: string[]) => {
    setSelection(ids);
    setSelectedLink(null);
  }, []);

  const draw = useDrawTools({ board, doc, tool, K, toScreen, selection, select, setTool, root });
  const notes = useComments({ board, doc, tool, toScreen, setTool, root });

  const elementAt = (target: EventTarget | null): string | null => {
    const el = (target as HTMLElement | null)?.closest?.('[data-el]');
    return el?.getAttribute('data-el') ?? null;
  };

  // ——— Changes ———
  const commit = board.commit;

  const deleteSelection = useCallback(() => {
    const d = board.read();
    if (!d) return;
    if (selectedLink) {
      commit([{ op: 'remove', links: [selectedLink] }]);
      setSelectedLink(null);
      return;
    }
    if (!selection.length) return;
    commit(removeOps(d, selection));
    setSelection([]);
  }, [board, commit, selection, selectedLink]);

  const duplicate = useCallback(() => {
    const d = board.read();
    if (!d || !selection.length) return;
    const { ops, ids } = pasteOps(d, copyOf(d, selection), 24, 24);
    commit(ops);
    select(ids);
  }, [board, commit, selection, select]);

  const group = useCallback(() => {
    const d = board.read();
    if (!d) return;
    const made = groupOps(d, selection);
    if (!made) return;
    commit(made.ops);
    select([made.groupId]);
  }, [board, commit, selection, select]);

  const ungroup = useCallback(() => {
    const d = board.read();
    if (!d) return;
    const made = ungroupOps(d, selection);
    if (!made) return;
    commit(made.ops);
    select(made.freed);
  }, [board, commit, selection, select]);

  const layer = useCallback(
    (move: LayerMove) => {
      const d = board.read();
      if (d && selection.length) commit(layerOps(d, selection, move));
    },
    [board, commit, selection],
  );

  const selectTied = useCallback(() => {
    const d = board.read();
    if (d && selection.length) select(tiedTo(d, selection));
  }, [board, selection, select]);

  /** Tidies the selection (layout.ts), gliding each thing to its new place; kept as one change. */
  const tidyUp = useCallback(() => {
    const d = board.read();
    if (!d || !canTidy(d, selection)) return;
    // Fill a box the shape of the screen.
    const ops = tidyOps(d, selection, size.w / Math.max(1, size.h));
    if (!ops.length) return;
    // Everything glides from where it was to where it goes (frames grow or shrink as they go).
    const end = applyOps(d, ops);
    const from = new Map(d.elements.map((e) => [e.id, e]));
    const moves = end.elements.filter((e) => {
      const a = from.get(e.id);
      return a && (a.x !== e.x || a.y !== e.y || a.w !== e.w || a.h !== e.h);
    });
    const g = board.begin();
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return g.commit(ops);
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / 380);
      if (t >= 1) return g.commit(ops);
      const k = 1 - Math.pow(1 - t, 3);
      const mix = (a: number, b: number) => a + (b - a) * k;
      g.update([
        {
          op: 'patch',
          elements: moves.map((e) => {
            const a = from.get(e.id)!;
            return { id: e.id, set: { x: mix(a.x, e.x), y: mix(a.y, e.y), w: mix(a.w, e.w), h: mix(a.h, e.h) } };
          }),
        },
      ]);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, [board, selection, size]);

  // A colour being dragged in the style bar shows as it goes, and is kept (and undone) as one change.
  const styleGesture = useRef<BoardGesture | null>(null);
  const previewStyle = useCallback(
    (ops: BoardOp[]) => {
      styleGesture.current ??= board.begin();
      styleGesture.current.update(ops);
    },
    [board],
  );
  const commitStyle = useCallback(
    (ops: BoardOp[]) => {
      const g = styleGesture.current;
      styleGesture.current = null;
      const d = board.read();
      const all = d ? [...ops, ...fitOps(applyOps(d, ops), ops)] : ops;
      if (g) g.commit(all);
      else commit(all);
    },
    [board, commit],
  );

  const toggleSnap = useCallback(() => {
    const d = board.read();
    if (d) commit([{ op: 'settings', settings: { snap: !d.settings.snap } }]);
  }, [board, commit]);

  const placeAt = useCallback((): Point => {
    const c = camRef.current;
    const k = c.z * ui;
    const p = pointer.current;
    const inside = p.x > 0 && p.y > 0 && p.x < size.w && p.y < size.h;
    const s = inside ? p : { x: size.w / 2, y: size.h / 2 };
    return { x: (s.x - c.x) / k, y: (s.y - c.y) / k };
  }, [size, ui]);

  /** Something pasted or dropped: a board copy, a link (as media), or text. */
  const putIn = useCallback(
    (text: string, at: Point) => {
      const d = board.read();
      if (!d) return;
      if (text.startsWith(CLIP_MARK)) {
        try {
          const data = JSON.parse(text.slice(CLIP_MARK.length)) as BoardClip;
          const box = unionBox(data.elements.filter((e) => !e.parentId).map((e) => ({ x: e.x, y: e.y, w: e.w, h: e.h })));
          const { ops, ids } = pasteOps(d, data, at.x - box.x - box.w / 2, at.y - box.y - box.h / 2);
          commit(ops);
          select(ids);
        } catch {
          onNotice('That couldn’t be pasted.');
        }
        return;
      }
      const url = parseUrl(text.trim());
      if (url && /^https?:$/.test(url.protocol) && !/\s/.test(text.trim())) {
        const { w, h } = mediaSize(url.href);
        const e = makeElement(d, { kind: 'media', x: at.x - w / 2, y: at.y - h / 2, w, h, media: { url: url.href, title: url.hostname.replace(/^www\./, '') + url.pathname.replace(/\/$/, '') } });
        commit([{ op: 'put', elements: [e] }]);
        select([e.id]);
        // Its title and picture, once its site says, if it's still there and still the stand-in.
        describeLink?.(url.href).then((info) => {
          const found = info && Object.fromEntries(Object.entries(info).filter(([, v]) => v));
          if (!found || !Object.keys(found).length) return;
          const now = board.read()?.elements.find((x) => x.id === e.id);
          if (now?.kind === 'media' && now.media.url === url.href) commit([{ op: 'patch', elements: [{ id: e.id, set: { media: { ...now.media, ...found } } }] }]);
        });
        return;
      }
      if (!text.trim()) return;
      const e = makeElement(d, { kind: 'text', x: at.x - 130, y: at.y - 20, w: 260, h: 40, text: text.trim(), style: { fontSize: 15 } });
      commit([{ op: 'put', elements: [e] }]);
      select([e.id]);
    },
    [board, commit, select, onNotice, describeLink],
  );

  /**
   * Media from the results or the browser, put on the board at a point:
   * one as itself, several as a collection (named for the search, if any).
   * Dropped, it goes where it was dropped; added with a button (`clear`),
   * it moves to the nearest spot clear of what's there.
   */
  const putMedia = useCallback(
    (items: readonly EmbedItem[], at: Point, query?: string, clear = false) => {
      const d = board.read();
      if (!d || !items.length) return;
      let cur = d;
      const made: BoardElement[] = [];
      const GAP = 24;
      const sizes = items.map((i) => mediaSize(i.url));
      const width = sizes.reduce((a, b) => a + b.w, 0) + GAP * (items.length - 1);
      let x = at.x - width / 2;
      items.forEach((item, i) => {
        const { w, h } = sizes[i];
        const e = makeElement(cur, {
          kind: 'media',
          x,
          y: at.y - h / 2,
          w,
          h,
          media: { url: item.url, title: item.title, image: item.image, source: item.source, duration: item.duration, views: item.views },
        });
        x += w + GAP;
        made.push(e);
        cur = { ...cur, elements: [...cur.elements, e] };
      });
      const put: BoardOp = { op: 'put', elements: made };
      const place = (ops: BoardOp[], ids: string[]) => {
        const moved = clear ? clearOf(applyOps(d, ops), ids, null) : [];
        commit([...ops, ...moved]);
        select(ids);
      };
      const c = made.length > 1 ? collectOps(cur, made.map((e) => e.id), query ? query.slice(0, 60) : undefined) : null;
      if (!c) {
        place([put], made.map((e) => e.id));
        return;
      }
      place([put, ...c.ops, { op: 'patch', elements: [{ id: c.id, set: { x: at.x - STACK.w / 2, y: at.y - STACK.h / 2, ...(query && { query }) } }] }], [c.id]);
    },
    [board, commit, select],
  );

  const viewCentre = useCallback((): Point => {
    const c = camRef.current;
    const k = c.z * ui;
    return { x: (size.w / 2 - c.x) / k, y: (size.h / 2 - c.y) / k };
  }, [size, ui]);

  // ——— Text editing ———
  const startEditing = useCallback(
    (id: string) => {
      const d = board.read();
      const e = d?.elements.find((x) => x.id === id);
      if (!e || (e.kind !== 'text' && !(e.kind === 'shape' && e.shape !== 'line' && e.shape !== 'arrow'))) return;
      select([id]);
      setEditing({ id, gesture: board.begin(), created: false, original: e.kind === 'text' ? e.text : (e.text ?? ''), h0: e.h });
    },
    [board, select],
  );

  const onText = useCallback(
    (text: string, height?: number) => {
      if (!editing) return;
      const d = board.read();
      const e = d?.elements.find((x) => x.id === editing.id);
      if (!e) return;
      const set: ElementPatch['set'] = { text };
      if (e.kind === 'text' && height !== undefined) set.h = Math.max(32, Math.ceil(height + 18));
      // A shape grows (downwards) to keep its words inside it, and gives the room back, but never below where it began.
      if (e.kind === 'shape' && height !== undefined) set.h = Math.max(editing.h0, Math.ceil((height + 20) * SHAPE_ROOM[e.shape]));
      if (editing.created) {
        editing.gesture.update([{ op: 'put', elements: [{ ...e, ...set } as BoardElement] }]);
      } else {
        // Patch from the start: the whole edit is one change.
        editing.gesture.update([{ op: 'patch', elements: [{ id: e.id, set: { ...set } }] }]);
      }
    },
    [board, editing],
  );

  const endEditing = useCallback(() => {
    if (!editing) return;
    const d = board.read();
    const e = d?.elements.find((x) => x.id === editing.id);
    setEditing(null);
    if (!e) return editing.gesture.cancel();
    const text = e.kind === 'text' || e.kind === 'shape' ? (e.text ?? '') : '';
    if (editing.created) {
      if (!text.trim()) {
        editing.gesture.cancel();
        setSelection([]);
      } else editing.gesture.commit([{ op: 'put', elements: [e] }]);
      return;
    }
    if (text === editing.original) return editing.gesture.cancel();
    if (e.kind === 'text' && !text.trim()) {
      editing.gesture.cancel();
      const now = board.read();
      if (now) commit(removeOps(now, [e.id]));
      setSelection([]);
      return;
    }
    editing.gesture.commit([{ op: 'patch', elements: [{ id: e.id, set: { text, h: e.h } }] }]);
  }, [board, editing, commit]);

  // ——— Pointer ———
  const onPointerDown = (ev: React.PointerEvent<HTMLDivElement>) => {
    const target = ev.target as HTMLElement;
    // Popovers (colours, menus) live outside the canvas but their events still bubble here through React.
    if (!root.current?.contains(target)) return;
    if (!doc || target.closest('[data-board-control], .sd-board-chrome, .sd-board-tools, .sd-board-zoom, .sd-board-minimap, .sd-board-linkbar, .sd-board-label-edit, textarea, input')) return;
    if (editing) endEditing();
    setMenu(null);
    const p = toWorld(ev.clientX, ev.clientY);
    const panning = ev.button === 1 || tool === 'hand' || space.current || previewing;
    if (ev.button !== 0 && !panning) return;
    root.current?.focus({ preventScroll: true });
    root.current?.setPointerCapture(ev.pointerId);
    if (panning) {
      drag.current = { type: 'pan', start: { x: ev.clientX, y: ev.clientY }, cam: camRef.current };
      setDragging(true);
      return;
    }
    const d = doc;
    if (notes.down(ev, p, target)) {
      setSelectedLink(null);
      return;
    }
    if (draw.down(ev, p, target)) {
      setSelectedLink(null);
      return;
    }

    if (tool === 'select') {
      const handle = target.getAttribute('data-handle') as HandleId | null;
      if (handle && selection.length) {
        if (handle === 'rotate') {
          const o = outline(selection[0])!;
          const c = centre(o);
          drag.current = { type: 'rotate', id: selection[0], gesture: board.begin(), base: d, start: Math.atan2(p.y - c.y, p.x - c.x), rotation: o.rotation ?? 0 };
        } else drag.current = { type: 'resize', handle, ids: selection, gesture: board.begin(), base: d };
        setDragging(true);
        return;
      }
      const link = target.closest('[data-link]')?.getAttribute('data-link');
      if (link) {
        setSelection([]);
        setSelectedLink(link);
        return;
      }
      const titled = target.closest('[data-frame-title]')?.getAttribute('data-frame-title');
      const hit = titled ?? elementAt(target);
      if (hit) {
        const pick = selectable(d, hit, entered);
        const e = view.els.get(pick)!;
        // A frame's empty space: drag to select what's in it; a click selects the frame.
        if (!titled && e.kind === 'frame' && view.index.get(e.id)?.length && !selection.includes(e.id)) {
          drag.current = { type: 'marquee', start: p, base: ev.shiftKey ? selection : [], additive: ev.shiftKey, frame: e.id };
          setSelectedLink(null);
          return;
        }
        let next = selection;
        if (ev.shiftKey) next = selection.includes(pick) ? selection.filter((x) => x !== pick) : [...selection, pick];
        else if (!selection.includes(pick)) next = [pick];
        select(next);
        if (entered && !withDescendants(d, [entered]).has(pick)) setEntered(null);
        if (!next.includes(pick)) return;
        drag.current = { type: 'move', start: p, ids: next, gesture: board.begin(), base: d, moved: false, clickSelect: !ev.shiftKey && selection.includes(pick) && selection.length > 1 ? pick : undefined };
        return;
      }
      if (!ev.shiftKey) select([]);
      setEntered(null);
      drag.current = { type: 'marquee', start: p, base: ev.shiftKey ? selection : [], additive: ev.shiftKey };
      return;
    }

    if (tool === 'link') {
      const hit = elementAt(target);
      if (!hit) return;
      const from = selectable(d, hit, entered);
      drag.current = { type: 'link', from, to: p, target: null };
      setDraft({ from, to: p, target: null });
      return;
    }

    if (tool === 'frame' || tool === 'text' || tool.startsWith('shape:')) {
      drag.current = { type: 'create', tool: tool as 'frame', start: p, gesture: board.begin(), base: d, id: null };
      setDragging(true);
    }
  };

  const createdBox = (start: Point, p: Point, toolId: string, shift: boolean, alt: boolean): Box & { flipX?: boolean; flipY?: boolean } => {
    let dx = p.x - start.x;
    let dy = p.y - start.y;
    const line = toolId === 'shape:line' || toolId === 'shape:arrow';
    if (shift) {
      if (line) {
        // Lines snap to the nearest 45°.
        const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
        const len = Math.hypot(dx, dy);
        dx = Math.round(Math.cos(angle) * len);
        dy = Math.round(Math.sin(angle) * len);
      } else {
        const s = Math.max(Math.abs(dx), Math.abs(dy));
        dx = Math.sign(dx || 1) * s;
        dy = Math.sign(dy || 1) * s;
      }
    }
    if (alt) {
      return { x: start.x - Math.abs(dx), y: start.y - Math.abs(dy), w: Math.abs(dx) * 2, h: Math.abs(dy) * 2, flipX: dx < 0 !== dy < 0 ? true : undefined };
    }
    return { x: Math.min(start.x, start.x + dx), y: Math.min(start.y, start.y + dy), w: Math.abs(dx), h: Math.abs(dy), flipX: line && dx < 0 ? true : undefined, flipY: line && dy < 0 ? true : undefined };
  };

  const newElementFor = (d: BoardDoc, toolId: string, box: Box & { flipX?: boolean; flipY?: boolean }): BoardElement => {
    if (toolId === 'frame') {
      const n = d.elements.filter((e) => e.kind === 'frame').length + 1;
      return makeElement(d, { kind: 'frame', name: `Frame ${n}`, ...box });
    }
    if (toolId === 'text') return makeElement(d, { kind: 'text', ...box, text: '', style: { fontSize: DEFAULT_FONT_SIZE } });
    const shape = toolId.slice(6) as ShapeKind;
    const line = shape === 'line' || shape === 'arrow';
    return makeElement(d, {
      kind: 'shape',
      shape,
      x: box.x,
      y: box.y,
      w: box.w,
      h: box.h,
      ...(box.flipX ? { flipX: true } : {}),
      ...(box.flipY ? { flipY: true } : {}),
      style: line ? { stroke: DEFAULT_LINE, strokeWidth: 2 } : { fill: DEFAULT_FILL, stroke: DEFAULT_LINE, strokeWidth: DEFAULT_BORDER, radius: shape === 'rect' ? 12 : undefined, fontSize: DEFAULT_FONT_SIZE },
    });
  };

  const resizeOps = (base: BoardDoc, ids: string[], handle: Exclude<HandleId, 'rotate'>, p: Point, shift: boolean, alt: boolean): BoardOp[] => {
    const hx = handle.includes('e') ? 1 : handle.includes('w') ? -1 : 0;
    const hy = handle.includes('s') ? 1 : handle.includes('n') ? -1 : 0;
    const single = ids.length === 1 ? base.elements.find((e) => e.id === ids[0]) : undefined;
    const box: Box & { rotation: number } = single && single.kind !== 'group' ? { x: single.x, y: single.y, w: single.w, h: single.h, rotation: single.rotation } : { ...selectionBox(base, ids)!, rotation: 0 };
    const lockDefault = single?.kind === 'media';
    const lock = (shift !== lockDefault) && box.w >= 1 && box.h >= 1;
    const c0 = centre(box);
    const lp = rotate(p, c0, -box.rotation);
    const ax = alt ? c0.x : c0.x - (hx * box.w) / 2;
    const ay = alt ? c0.y : c0.y - (hy * box.h) / 2;
    const k = alt ? 2 : 1;
    let w = hx ? (lp.x - ax) * hx * k : box.w;
    let h = hy ? (lp.y - ay) * hy * k : box.h;
    if (lock) {
      if (hx && hy) {
        const s = Math.max(Math.abs(w) / box.w, Math.abs(h) / box.h);
        w = Math.sign(w || 1) * box.w * s;
        h = Math.sign(h || 1) * box.h * s;
      } else if (hx) h = (box.h * Math.abs(w)) / box.w;
      else w = (box.w * Math.abs(h)) / box.h;
    }
    const line = single?.kind === 'shape' && (single.shape === 'line' || single.shape === 'arrow');
    if (!line) {
      w = hx && w < MIN_SIZE ? MIN_SIZE : w;
      h = hy && h < MIN_SIZE ? MIN_SIZE : h;
    }
    const ncx = hx && !alt ? ax + (hx * w) / 2 : c0.x;
    const ncy = hy && !alt ? ay + (hy * h) / 2 : c0.y;
    const wc = rotate({ x: ncx, y: ncy }, c0, box.rotation);
    const nb = { x: wc.x - Math.abs(w) / 2, y: wc.y - Math.abs(h) / 2, w: Math.abs(w), h: Math.abs(h) };
    if (single && single.kind !== 'group') {
      const set: ElementPatch['set'] = { ...nb };
      if (line) {
        if (w < 0) set.flipX = !(single.kind === 'shape' && single.flipX);
        if (h < 0) set.flipY = !(single.kind === 'shape' && single.flipY);
      }
      return [{ op: 'patch', elements: [{ id: single.id, set }] }];
    }
    // Several, or a group: everything in them scales with the box.
    const sx = box.w ? nb.w / box.w : 1;
    const sy = box.h ? nb.h / box.h : 1;
    const leaves = base.elements.filter((e) => withDescendants(base, outermost(base, ids)).has(e.id) && e.kind !== 'group');
    return [
      {
        op: 'patch',
        elements: leaves.map((e) => {
          const c = centre(e);
          const nc = { x: nb.x + (c.x - box.x) * sx, y: nb.y + (c.y - box.y) * sy };
          const nw = Math.max(1, e.w * sx);
          const nh = Math.max(e.kind === 'shape' && (e.shape === 'line' || e.shape === 'arrow') ? 0 : 1, e.h * sy);
          return { id: e.id, set: { x: nc.x - nw / 2, y: nc.y - nh / 2, w: nw, h: nh } };
        }),
      },
    ];
  };

  const onPointerMove = (ev: React.PointerEvent<HTMLDivElement>) => {
    const r = root.current?.getBoundingClientRect();
    if (r) {
      pointer.current = { x: ev.clientX - r.left, y: ev.clientY - r.top };
      // The top bar comes up near the top edge, but not over something the pointer is evidently on (a card, a note, the find
      // bar, the results), and not mid-drag; once up, it stays while the pointer is still near the top.
      const inBand = ev.clientY - r.top < 64;
      const under = (document.elementFromPoint(ev.clientX, ev.clientY) ?? ev.target) as Element;
      // The results carousel's own empty space isn't something: only its items and its bar are.
      const onCarousel = !!under.closest('.sd-board-carousel') && !under.closest('.sd-board-carousel__card, .sd-board-carousel__bar, .sd-board-carousel__pull');
      const busy = ev.buttons !== 0 || (!onCarousel && !!under.closest(OVER_SOMETHING));
      setNearTop((was) => inBand && (was || !busy));
      // Not while dragging: the prompt mustn't come up under a drop.
      setNearBottom(ev.buttons === 0 && r.bottom - ev.clientY < 56);
    }
    if (notes.move(ev)) return;
    if (draw.move(ev, toWorld(ev.clientX, ev.clientY))) return;
    const g = drag.current;
    if (!doc) return;
    if (!g) {
      // What's under the pointer: outlined, and its label after a moment.
      if (tool === 'select' || tool === 'link') {
        const hit = elementAt(ev.target) ?? (ev.target as HTMLElement).closest?.('[data-frame-title]')?.getAttribute('data-frame-title') ?? null;
        const pick = hit ? selectable(doc, hit, entered) : null;
        if (pick !== hover) {
          setHover(pick);
          setLabelFor(null);
          if (labelTimer.current) clearTimeout(labelTimer.current);
          if (pick && view.els.get(pick)?.label) labelTimer.current = window.setTimeout(() => setLabelFor(pick), 600);
        }
      }
      return;
    }
    const p = toWorld(ev.clientX, ev.clientY);
    switch (g.type) {
      case 'pan':
        setCam({ ...g.cam, x: g.cam.x + ev.clientX - g.start.x, y: g.cam.y + ev.clientY - g.start.y });
        return;
      case 'marquee': {
        const box = { x: Math.min(g.start.x, p.x), y: Math.min(g.start.y, p.y), w: Math.abs(p.x - g.start.x), h: Math.abs(p.y - g.start.y) };
        setMarquee(box);
        // Things wholly or partly in the box, at the level a click picks (inside the frame it started in, if any).
        const picked = new Set(g.base);
        for (const e of doc.elements) {
          if (e.kind === 'group' || e.kind === 'comment' || view.hidden.has(e.id)) continue;
          if ((view.frameOf.get(e.id) ?? null) !== (g.frame ?? null) && !(g.frame && withDescendants(doc, [g.frame]).has(e.id))) continue;
          if (e.id === g.frame) continue;
          if (boxesMeet(box, view.boxes.get(e.id)!)) picked.add(selectable(doc, e.id, entered));
        }
        if (g.frame) picked.delete(g.frame);
        setSelection([...picked]);
        return;
      }
      case 'move': {
        let dx = p.x - g.start.x;
        let dy = p.y - g.start.y;
        if (!g.moved && Math.hypot(dx * K, dy * K) < 3) return;
        g.moved = true;
        setDragging(true);
        if (g.base.settings.snap && !mod(ev)) {
          const moving = withDescendants(g.base, outermost(g.base, g.ids));
          const sel = selectionBox(g.base, g.ids)!;
          const others = g.base.elements.filter((e) => !moving.has(e.id) && e.kind !== 'group').map((e) => view.boxes.get(e.id) ?? e);
          const s = snapBox({ ...sel, x: sel.x + dx, y: sel.y + dy }, others, 6 / K);
          dx += s.dx;
          dy += s.dy;
          setGuides(s.guides);
        }
        g.gesture.update(moveOps(g.base, g.ids, dx, dy));
        return;
      }
      case 'resize':
        g.gesture.update(resizeOps(g.base, g.ids, g.handle, p, ev.shiftKey, ev.altKey));
        return;
      case 'rotate': {
        const o = outline(g.id)!;
        const c = centre(o);
        let deg = g.rotation + ((Math.atan2(p.y - c.y, p.x - c.x) - g.start) * 180) / Math.PI;
        deg = ((deg % 360) + 540) % 360 - 180;
        if (ev.shiftKey) deg = Math.round(deg / 15) * 15;
        g.gesture.update([{ op: 'patch', elements: [{ id: g.id, set: { rotation: Math.round(deg * 10) / 10 } }] }]);
        return;
      }
      case 'create': {
        if (!g.id && Math.hypot((p.x - g.start.x) * K, (p.y - g.start.y) * K) < 4) return;
        const box = createdBox(g.start, p, g.tool, ev.shiftKey, ev.altKey);
        if (!g.id) {
          const e = newElementFor(g.base, g.tool, box);
          g.id = e.id;
          g.gesture.update([{ op: 'put', elements: [e] }]);
          (g as { made?: BoardElement }).made = e;
        } else {
          const made = (g as { made?: BoardElement }).made!;
          g.gesture.update([{ op: 'put', elements: [{ ...made, ...box, h: g.tool === 'text' ? Math.max(40, box.h) : box.h } as BoardElement] }]);
        }
        return;
      }
      case 'link': {
        // The pointer is held by the canvas while drawing: look at what's under it.
        const hit = elementAt(document.elementFromPoint(ev.clientX, ev.clientY));
        const t = hit ? selectable(doc, hit, entered) : null;
        g.to = p;
        g.target = t && t !== g.from ? t : null;
        setDraft({ from: g.from, to: p, target: g.target });
        return;
      }
    }
  };

  const onPointerUp = (ev: React.PointerEvent<HTMLDivElement>) => {
    if (notes.up() || draw.up()) return;
    const g = drag.current;
    drag.current = null;
    setDragging(false);
    setGuides([]);
    if (!g || !doc) return;
    const p = toWorld(ev.clientX, ev.clientY);
    switch (g.type) {
      case 'marquee':
        if (!marquee && g.frame) select([g.frame]);
        setMarquee(null);
        return;
      case 'move': {
        if (!g.moved) {
          g.gesture.cancel();
          if (g.clickSelect) select([g.clickSelect]);
          return;
        }
        const now = board.read()!;
        const moved = moveOpsFrom(g.base, now, g.ids);
        const movedDoc = applyOps(g.base, moved);
        const refiled = refileOps(movedDoc, g.ids);
        g.gesture.commit([...moved, ...refiled, ...afterRefile(movedDoc, refiled)]);
        return;
      }
      case 'resize':
      case 'rotate': {
        const now = board.read()!;
        const ids = g.type === 'rotate' ? [g.id] : withDescendants(g.base, outermost(g.base, g.ids));
        const patches = [...ids].flatMap((id) => {
          const a = g.base.elements.find((e) => e.id === id);
          const b = now.elements.find((e) => e.id === id);
          if (!a || !b || a === b) return [];
          return [{ id, set: { x: b.x, y: b.y, w: b.w, h: b.h, rotation: b.rotation, ...(b.kind === 'shape' ? { flipX: b.flipX, flipY: b.flipY } : {}) } }];
        });
        if (patches.length) g.gesture.commit([{ op: 'patch', elements: patches }]);
        else g.gesture.cancel();
        return;
      }
      case 'create': {
        let made = (g as { made?: BoardElement }).made;
        if (!made) {
          const [w, h] = DEFAULT_SIZE(g.tool);
          made = newElementFor(g.base, g.tool, { x: p.x - (g.tool === 'text' ? 12 : w / 2), y: p.y - (g.tool === 'text' ? 20 : h / 2), w, h });
        } else made = board.read()!.elements.find((e) => e.id === made!.id) ?? made;
        if (g.tool === 'text') {
          g.gesture.update([{ op: 'put', elements: [made] }]);
          setSelection([made.id]);
          setEditing({ id: made.id, gesture: g.gesture, created: true, original: '', h0: made.h });
          setTool('select');
          return;
        }
        const ops: BoardOp[] = [{ op: 'put', elements: [made] }];
        if (made.kind === 'frame') ops.push(...adoptIntoFrame(applyOps(g.base, ops), made));
        g.gesture.commit(ops);
        select([made.id]);
        setTool('select');
        return;
      }
      case 'link': {
        setDraft(null);
        if (!g.target) return;
        if (doc.links.some((l) => (l.from === g.from && l.to === g.target) || (l.from === g.target && l.to === g.from))) {
          onNotice('Those two are already tied.');
          return;
        }
        const link: BoardLink = { id: newBoardId('bln'), from: g.from, to: g.target, arrow: 'none', createdBy: 'user', createdAt: new Date().toISOString() };
        commit([{ op: 'put', links: [link] }]);
        setSelectedLink(link.id);
        setSelection([]);
        return;
      }
      default:
        return;
    }
  };

  const onDoubleClick = (ev: React.MouseEvent) => {
    if (!doc || previewing || !root.current?.contains(ev.target as Node)) return;
    // The canvas holds the pointer after a press, so the event comes to it: look at what's under the pointer.
    const target = (document.elementFromPoint(ev.clientX, ev.clientY) ?? ev.target) as HTMLElement;
    if (draw.doubleClick(target) || tool !== 'select') return;
    if (target.closest('[data-board-control], [data-comment], textarea, input')) return;
    const link = target.closest('[data-link]')?.getAttribute('data-link');
    if (link) {
      const l = doc.links.find((x) => x.id === link)!;
      const a = view.boxes.get(l.from);
      const b = view.boxes.get(l.to);
      if (a && b) setLabelEdit({ kind: 'link', id: link, value: l.label ?? '', at: curvePoint(linkCurve(l, a, b), 0.5) });
      return;
    }
    const titled = target.closest('[data-frame-title]')?.getAttribute('data-frame-title');
    if (titled) {
      const f = view.els.get(titled);
      if (f?.kind === 'frame') setLabelEdit({ kind: 'frame', id: f.id, value: f.name, at: { x: f.x, y: f.y } });
      return;
    }
    const hit = elementAt(target);
    if (!hit) return;
    const pick = selectable(doc, hit, entered);
    const e = view.els.get(pick)!;
    if (e.kind === 'group') {
      // Into the group: what's under the pointer is picked inside it.
      setEntered(e.id);
      select([selectable(doc, hit, e.id)]);
      return;
    }
    if (e.kind === 'media' && embedTarget(e.media.url).player) {
      setFocusPlay(e.id);
      return;
    }
    if (e.kind === 'collection') {
      // A closed one opens; on an open one's name, rename it.
      if (!e.open) commit(openOps(doc, e.id));
      else if (target.closest('[data-collection-name]')) setLabelEdit({ kind: 'frame', id: e.id, value: e.name, at: { x: e.x + 14, y: e.y + 34 } });
      return;
    }
    startEditing(e.id);
  };

  const onContextMenu = (ev: React.MouseEvent) => {
    if (!doc) return;
    const target = ev.target as HTMLElement;
    if (previewing && root.current?.contains(target) && !target.closest('textarea, input')) {
      ev.preventDefault();
      return;
    }
    if (!root.current?.contains(target) || target.closest('textarea, input, .sd-board-chrome, .sd-board-tools')) return;
    ev.preventDefault();
    const r = root.current!.getBoundingClientRect();
    const link = target.closest('[data-link]')?.getAttribute('data-link');
    const hit = elementAt(target);
    if (link) {
      setSelectedLink(link);
      setSelection([]);
    } else if (hit) {
      const pick = selectable(doc, hit, entered);
      if (!selection.includes(pick)) select([pick]);
    }
    setMenu({ x: ev.clientX - r.left, y: ev.clientY - r.top, kind: link ? 'link' : hit ? 'selection' : 'canvas' });
  };

  // ——— Find ———
  const openFind = useCallback(() => {
    setFind((f) => f ?? EMPTY_FIND);
    setFindFocus((n) => n + 1);
  }, []);
  const sourceOf = useCallback((url: string) => embedTarget(url).platform, []);
  const found = useMemo(() => (doc && find && isFinding(find) ? findOn(doc, find, sourceOf) : null), [doc, find, sourceOf]);
  const facets = useMemo(() => (doc && find ? findFacets(doc, sourceOf) : { kinds: [], sources: [] }), [doc, find, sourceOf]);
  // A new query starts before the first hit.
  useEffect(() => setFindAt(-1), [find]);
  const stepFind = useCallback(
    (by: 1 | -1) => {
      const hits = found?.hits ?? [];
      if (!hits.length) return;
      const n = hits.length;
      const next = findAt < 0 ? (by === 1 ? 0 : n - 1) : (findAt + by + n) % n;
      setFindAt(next);
      // The view moves to it, keeping the zoom unless it doesn't fit.
      fitTo(view.boxes.get(hits[next]) ?? null, camRef.current.z);
    },
    [found, findAt, fitTo, view],
  );

  // ——— Keys, clipboard ———
  const acceptProposal = useCallback(() => {
    if (!proposal || !proposal.ops.length) return;
    board.commit(proposal.ops, 'agent');
    const added = [...proposal.marks].filter(([id, m]) => m === 'added' && !proposal.after.elements.find((e) => e.id === id)?.parentId).map(([id]) => id);
    agent.dismiss();
    select(added);
  }, [proposal, board, agent, select]);

  const latest = useRef({ selection, selectedLink, editing, tool, doc, entered, labelEdit, menu, focusPlay, playing, agent, find, previewing, acceptProposal });
  latest.current = { selection, selectedLink, editing, tool, doc, entered, labelEdit, menu, focusPlay, playing, agent, find, previewing, acceptProposal };

  const fitAll = useCallback(() => fitTo(allBox(), 2), [fitTo, allBox]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = latest.current;
      if (s.focusPlay && e.key === 'Escape') {
        setFocusPlay(null);
        return;
      }
      if (!s.doc || isTyping(e.target) || s.labelEdit || s.menu || document.querySelector('[role="dialog"]')) return;
      if (!root.current?.isConnected) return;
      const k = e.key;
      if (s.previewing) {
        // A proposal on the board: Enter takes it, Escape leaves it; the view still moves.
        const box = k === '/' ? dock.current?.querySelector('textarea') : null;
        if (box) {
          e.preventDefault();
          box.focus();
        } else if (k === 'Enter' && !mod(e) && !e.repeat) {
          e.preventDefault();
          s.acceptProposal();
        } else if (k === 'Escape') s.agent.dismiss();
        else if (k === ' ' && !e.repeat) {
          space.current = true;
          root.current.dataset.space = '';
          e.preventDefault();
        } else if (e.shiftKey && k === '!') fitAll();
        else if (e.shiftKey && (k === ')' || k === '0')) zoomAt(1);
        else if (mod(e) && ['z', 'y', 'f'].includes(k.toLowerCase())) e.preventDefault();
        return;
      }
      if (!mod(e) && (notes.keyRef.current(e) || draw.keyRef.current(e))) return;
      if (k === ' ' && !e.repeat) {
        space.current = true;
        root.current.dataset.space = '';
        e.preventDefault();
        return;
      }
      if (mod(e)) {
        const lower = k.toLowerCase();
        if (lower === 'z') {
          e.preventDefault();
          if (e.shiftKey) board.redo();
          else board.undo();
        } else if (lower === 'y') {
          e.preventDefault();
          board.redo();
        } else if (lower === 'a') {
          e.preventDefault();
          const top = s.doc.elements.filter((x) => (s.entered ? x.parentId === s.entered : !x.parentId || view.els.get(x.parentId)?.kind === 'frame' && false) && true);
          select((s.entered ? top : s.doc.elements.filter((x) => !x.parentId && x.kind !== 'comment')).map((x) => x.id));
        } else if (lower === 'd') {
          e.preventDefault();
          duplicate();
        } else if (lower === 'g') {
          e.preventDefault();
          if (e.shiftKey) ungroup();
          else group();
        } else if (k === ']' || k === '[') {
          e.preventDefault();
          layer(k === ']' ? (e.altKey ? 'front' : 'forward') : e.altKey ? 'back' : 'backward');
        } else if (k === '=' || k === '+') {
          e.preventDefault();
          zoomAt(camRef.current.z * 1.25);
        } else if (k === '-') {
          e.preventDefault();
          zoomAt(camRef.current.z / 1.25);
        } else if (k === '0') {
          e.preventDefault();
          zoomAt(1);
        } else if (k === '.') {
          e.preventDefault();
          setPinned((x) => !x);
        } else if (k === "'") {
          e.preventDefault();
          toggleSnap();
        } else if (lower === 'f') {
          e.preventDefault();
          openFind();
        }
        return;
      }
      if (k === 'Escape') {
        if (s.focusPlay) setFocusPlay(null);
        else if (s.playing) setPlaying(null);
        else if (s.tool !== 'select') setTool('select');
        else if (s.entered) {
          select([s.entered]);
          setEntered(null);
        } else if (s.find) setFind(null);
        else if (s.selection.length || s.agent.state.status === 'idle') select([]);
        else s.agent.dismiss(); // then the results, or what the prompt said
        return;
      }
      // "/" goes to the prompt.
      if (k === '/' && dock.current) {
        const box = dock.current.querySelector('textarea');
        if (box) {
          e.preventDefault();
          box.focus();
          return;
        }
      }
      if (k === 'Delete' || k === 'Backspace') {
        e.preventDefault();
        deleteSelection();
        return;
      }
      if (k === 'Enter' && s.selection.length === 1) {
        const el = view.els.get(s.selection[0]);
        if (el?.kind === 'group') {
          setEntered(el.id);
          select(view.index.get(el.id)?.map((c) => c.id) ?? []);
        } else if (el) startEditing(el.id);
        e.preventDefault();
        return;
      }
      if (k.startsWith('Arrow') && s.selection.length) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = k === 'ArrowLeft' ? -step : k === 'ArrowRight' ? step : 0;
        const dy = k === 'ArrowUp' ? -step : k === 'ArrowDown' ? step : 0;
        commit(moveOps(s.doc, s.selection, dx, dy));
        return;
      }
      if (e.shiftKey && k === '!') {
        fitAll();
        return;
      }
      if (e.shiftKey && (k === ')' || k === '0')) {
        zoomAt(1);
        return;
      }
      if (e.altKey) return;
      const t = toolForKey(k.length === 1 ? k : '', e.shiftKey);
      if (t) setTool(t.id);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ') {
        space.current = false;
        if (root.current) delete root.current.dataset.space;
      }
    };
    const onCopy = (e: ClipboardEvent) => {
      const s = latest.current;
      if (!s.doc || s.previewing || isTyping(e.target) || !s.selection.length || !root.current?.isConnected) return;
      const data = copyOf(s.doc, s.selection);
      clip.current = data;
      e.clipboardData?.setData('text/plain', CLIP_MARK + JSON.stringify(data));
      e.preventDefault();
      if (e.type === 'cut') {
        commit(removeOps(s.doc, s.selection));
        setSelection([]);
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      const s = latest.current;
      if (!s.doc || s.previewing || isTyping(e.target) || !root.current?.isConnected || document.querySelector('[role="dialog"]')) return;
      const text = e.clipboardData?.getData('text/plain') ?? '';
      e.preventDefault();
      putIn(text, placeAt());
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    document.addEventListener('copy', onCopy);
    document.addEventListener('cut', onCopy);
    document.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('cut', onCopy);
      document.removeEventListener('paste', onPaste);
    };
  }, [board, commit, deleteSelection, duplicate, group, ungroup, layer, zoomAt, select, setTool, startEditing, putIn, placeAt, view, fitAll, toggleSnap, openFind]);

  // Selected things that are gone (undone, deleted) drop out of the selection.
  useEffect(() => {
    if (!doc) return;
    // Nor do comments (they're pins, not things on the board), or what's hidden in a closed collection.
    const keep = (id: string) => view.els.has(id) && !view.hidden.has(id) && view.els.get(id)?.kind !== 'comment';
    setSelection((s) => (s.every(keep) ? s : s.filter(keep)));
    setSelectedLink((l) => (l && !doc.links.some((x) => x.id === l) ? null : l));
  }, [doc, view]);

  // A proposal arrives: nothing stays selected (nothing can be edited until it's accepted or dismissed), and if what it changes is out of view, the view takes it in.
  useEffect(() => {
    if (!proposing) return;
    select([]);
    setHover(null);
    setMenu(null);
    setLabelEdit(null);
  }, [proposing, select]);
  const proposalShown = useRef<typeof proposal>(null);
  useEffect(() => {
    if (!proposal || proposalShown.current?.after === proposal.after) return;
    const first = !proposalShown.current;
    proposalShown.current = proposal;
    if (!first) return;
    const marked = [...proposal.marks.keys()].flatMap((id) => {
      const e = proposal.shown.elements.find((x) => x.id === id);
      return e ? [elementBounds(proposal.shown, e)] : [];
    });
    if (!marked.length) return;
    const box = unionBox(marked);
    const c = camRef.current;
    const k = c.z * ui;
    const a = { x: box.x * k + c.x, y: box.y * k + c.y };
    const b = { x: (box.x + box.w) * k + c.x, y: (box.y + box.h) * k + c.y };
    if (a.x < 40 || a.y < 60 || b.x > size.w - 40 || b.y > size.h - 260) fitTo(unionBox([box, { x: -c.x / k, y: -c.y / k, w: size.w / k, h: size.h / k }]), c.z);
  }, [proposal, ui, size, fitTo]);
  useEffect(() => {
    if (!proposal) proposalShown.current = null;
  }, [proposal]);
  // What an answer is about, as chips.
  const cites = useMemo((): CiteChip[] => {
    if (agent.state.status !== 'answer' || !doc) return [];
    const { reading, key } = readBoard(doc, { board: title, focus: agent.state.cites, budget: agent.state.cites.length, sourceOf });
    return reading.items.map((i) => ({ id: key.idOf.get(i.ref)!, name: nameOf(i), kind: i.kind, source: i.source }));
  }, [agent.state, doc, title, sourceOf]);

  // ——— Drawing ———
  if (!doc) return <div className="sd-board" ref={root} aria-busy="true" />;

  const inCollection = (e: BoardElement) => !!e.parentId && view.els.get(e.parentId)?.kind === 'collection';
  const elementView = (e: BoardElement, origin: Point) => (
    <BoardElementView
      key={e.id}
      element={e}
      origin={origin}
      editing={editing?.id === e.id}
      onText={onText}
      onEndEdit={endEditing}
      playing={playing === e.id}
      onPlay={() => setPlaying(e.id)}
      onFocusPlay={() => setFocusPlay(e.id)}
      onOpenLink={onOpenLink}
      members={e.kind === 'collection' ? view.index.get(e.id) : undefined}
      onToggle={e.kind === 'collection' ? () => commit(e.open ? closeOps(doc, e.id) : openOps(doc, e.id)) : undefined}
      dimmed={!!found && !found.lit.has(e.id)}
    />
  );
  const renderChildren = (frameId: string | null, origin: Point): ReactNode =>
    view.sorted
      .filter((e) => (view.frameOf.get(e.id) ?? null) === frameId && e.kind !== 'group' && e.kind !== 'comment' && !view.hidden.has(e.id) && !inCollection(e))
      .map((e) => {
        const el = elementView(e, origin);
        // An open collection's sheet, then what's on it.
        if (e.kind === 'collection')
          return e.open ? (
            <Fragment key={e.id}>
              {el}
              {view.sorted.filter((c) => c.parentId === e.id && !view.hidden.has(c.id)).map((c) => elementView(c, origin))}
            </Fragment>
          ) : (
            el
          );
        if (e.kind !== 'frame') return el;
        // A frame's own sheet, then what's in it, clipped to it.
        return frameId === null ? (
          <div key={e.id} className="sd-board-clip" style={{ left: e.x - origin.x, top: e.y - origin.y, width: e.w, height: e.h }}>
            {renderChildren(e.id, { x: e.x, y: e.y })}
          </div>
        ) : (
          <div key={e.id} className="sd-board-nested">
            {el}
            <div className="sd-board-clip" style={{ left: e.x - origin.x, top: e.y - origin.y, width: e.w, height: e.h }}>
              {renderChildren(e.id, { x: e.x, y: e.y })}
            </div>
          </div>
        );
      });

  const topFrames = view.sorted.filter((e) => e.kind === 'frame' && view.frameOf.get(e.id) === null);
  const one = selection.length === 1 ? view.els.get(selection[0]) : undefined;
  const selOutline: Outline | null = one ? outline(one.id) : selection.length > 1 ? selectionBox(doc, selection) : null;
  // A collection's size is its stack's, or its sheet's grid: it isn't resized or turned.
  const handles = editing || !selOutline || one?.kind === 'collection' ? 'none' : one?.kind === 'text' ? 'width' : 'all';
  const rotatable = !!one && !editing && one.kind !== 'frame' && one.kind !== 'group' && one.kind !== 'collection';
  const linkSel = selectedLink ? doc.links.find((l) => l.id === selectedLink) : undefined;
  const nodes =
    tool === 'link' && !draft && hover
      ? SIDES.map((side) => sideAnchor(view.boxes.get(hover)!, side).at)
      : [];
  let draftCurve: Curve | null = null;
  if (draft) {
    const a = view.boxes.get(draft.from);
    if (a) {
      const t = draft.target ? view.boxes.get(draft.target) : undefined;
      if (t) {
        const [fs, ts] = facingSides(a, t);
        draftCurve = curveBetween(sideAnchor(a, fs), sideAnchor(t, ts));
      } else {
        const [fs] = facingSides(a, { x: draft.to.x, y: draft.to.y, w: 0, h: 0 });
        draftCurve = curveBetween(sideAnchor(a, fs), { at: draft.to });
      }
    }
  }
  // Watching something (a video enlarged over the board, or anything full screen), the top bar stays away, pinned or not.
  const chromeShown = !focusPlay && !fullscreen && (pinned || nearTop || renamingTitle);
  // The style bar: over the selection (under it, near the top), with what the selection can change.
  const styleAt = (() => {
    if (!selOutline || editing || labelEdit || dragging || tool !== 'select' || draw.editingPoints) return null;
    const pts = corners(selOutline).map(toScreen);
    const top = Math.min(...pts.map((q) => q.y));
    const bottom = Math.max(...pts.map((q) => q.y));
    const x = Math.min(size.w - 140, Math.max(140, (Math.min(...pts.map((q) => q.x)) + Math.max(...pts.map((q) => q.x))) / 2));
    return top < 110 ? { x, y: bottom, below: true } : { x, y: top, below: false };
  })();
  const styled = selection.flatMap((id) => {
    const e = view.els.get(id);
    if (!e) return [];
    return e.kind === 'group' ? [...withDescendants(doc, [id])].map((x) => view.els.get(x)!).filter((x) => x.kind !== 'group' && view.frameOf.get(x.id) === view.frameOf.get(id)) : [e];
  });
  const tied = selection.length > 0 && hasTies(doc, selection);
  const tidyable = canTidy(doc, selection);
  const frameTitles = view.sorted.filter((e) => e.kind === 'frame');
  const showTitle = (id: string) => cam.z < 0.6 || hover === id || selection.includes(id) || labelEdit?.id === id;
  const labelEl = labelFor ? view.els.get(labelFor) : undefined;
  const onBoardUrls = new Set(doc.elements.flatMap((x) => (x.kind === 'media' ? [x.media.url] : [])));
  const focusEl = focusPlay ? view.els.get(focusPlay) : undefined;

  return (
    <div
      ref={root}
      className="sd-board"
      tabIndex={-1}
      data-tool={tool}
      data-dragging={dragging || undefined}
      data-finding={found ? '' : undefined}
      data-previewing={previewing || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={() => {
        setNearTop(false);
        setNearBottom(false);
        if (!drag.current) setHover(null);
      }}
      onDoubleClick={onDoubleClick}
      onContextMenu={onContextMenu}
      onDragOver={(e) => {
        if (previewing) return;
        const t = e.dataTransfer.types;
        if (t.includes(MEDIA_DRAG) || t.includes('text/uri-list') || t.includes('text/plain')) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }
      }}
      onDrop={(e) => {
        if (previewing) return;
        const media = readMediaDrag(e.dataTransfer);
        if (media) {
          e.preventDefault();
          putMedia(media.items, toWorld(e.clientX, e.clientY), media.query);
          return;
        }
        const text = e.dataTransfer.getData('text/uri-list').split('\n').find((l) => l && !l.startsWith('#')) || e.dataTransfer.getData('text/plain');
        if (!text) return;
        e.preventDefault();
        putIn(text, toWorld(e.clientX, e.clientY));
      }}
      style={gridStyle(cam, K)}
    >
      <div className="sd-board__world" style={{ transform: `translate(${cam.x}px, ${cam.y}px) scale(${K})` }}>
        <div className="sd-board__frames">
          {topFrames.map((f) => (
            <BoardElementView key={f.id} element={f} dimmed={!!found && !found.lit.has(f.id)} />
          ))}
        </div>
        <BoardLinks links={view.links} boxes={view.boxes} selected={selectedLink} proposed={proposal?.links} />
        <div className="sd-board__elements">{renderChildren(null, { x: 0, y: 0 })}</div>
      </div>

      {frameTitles.map((f) => {
        const p = toScreen({ x: f.x, y: f.y });
        return (
          <button
            key={f.id}
            type="button"
            className="sd-board-frame-title"
            data-frame-title={f.id}
            data-shown={showTitle(f.id) || undefined}
            style={{ left: p.x, top: p.y - 22, maxWidth: Math.max(40, f.w * K) }}
            tabIndex={-1}
          >
            {f.kind === 'frame' ? f.name : ''}
          </button>
        );
      })}

      <BoardOverlay
        toScreen={toScreen}
        selection={draw.editingPoints ? null : selOutline}
        handles={handles}
        rotatable={rotatable}
        members={selection.length > 1 ? selection.flatMap((id) => outline(id) ?? []) : []}
        hover={hover && !selection.includes(hover) && !drag.current && tool === 'select' ? outline(hover) : tool === 'link' && hover && !draft ? outline(hover) : null}
        target={draft?.target ? outline(draft.target) : null}
        marquee={marquee}
        guides={guides}
        nodes={nodes}
        draft={draftCurve}
      />
      {draw.layer}
      {draw.inkBar}
      {notes.layer}

      {labelEl?.label && !drag.current && (
        <LabelBubble at={toScreen({ x: centre(view.boxes.get(labelEl.id)!).x, y: view.boxes.get(labelEl.id)!.y })} text={labelEl.label} />
      )}

      {linkSel && !labelEdit && (
        <LinkBar
          at={(() => {
            const a = view.boxes.get(linkSel.from);
            const b = view.boxes.get(linkSel.to);
            return a && b ? toScreen(curvePoint(linkCurve(linkSel, a, b), 0.5)) : { x: -999, y: -999 };
          })()}
          link={linkSel}
          onArrow={() => commit([{ op: 'patch', links: [{ id: linkSel.id, set: { arrow: ARROW_STEPS[(ARROW_STEPS.indexOf(linkSel.arrow) + 1) % ARROW_STEPS.length] } }] }])}
          onLabel={() => {
            const a = view.boxes.get(linkSel.from)!;
            const b = view.boxes.get(linkSel.to)!;
            setLabelEdit({ kind: 'link', id: linkSel.id, value: linkSel.label ?? '', at: curvePoint(linkCurve(linkSel, a, b), 0.5) });
          }}
          onDelete={() => {
            commit([{ op: 'remove', links: [linkSel.id] }]);
            setSelectedLink(null);
          }}
        />
      )}

      {styleAt && (
        <BoardStyleBar
          at={styleAt}
          elements={styled}
          onPreview={previewStyle}
          onCommit={commitStyle}
          onSelectTied={tied ? selectTied : undefined}
          onTidy={tidyable ? tidyUp : undefined}
        />
      )}

      {labelEdit && (
        <LabelEditor
          edit={labelEdit}
          at={toScreen(labelEdit.at)}
          onDone={(value) => {
            const v = value.trim();
            setLabelEdit(null);
            if (labelEdit.kind === 'link') commit([{ op: 'patch', links: [{ id: labelEdit.id, set: { label: v || undefined } }] }]);
            else if (labelEdit.kind === 'frame') commit([{ op: 'patch', elements: [{ id: labelEdit.id, set: { name: v || (view.els.get(labelEdit.id)?.kind === 'collection' ? 'Collection' : 'Frame') } }] }]);
            else if (labelEdit.kind === 'element') commit([{ op: 'patch', elements: [{ id: labelEdit.id, set: { label: v || undefined } }] }]);
          }}
          onCancel={() => setLabelEdit(null)}
        />
      )}

      <header className="sd-board-chrome" data-shown={chromeShown || undefined} style={{ paddingLeft: topInset + 16 }}>
        <nav className="sd-board-crumbs" aria-label="Board">
          {trail.map((t) => (
            <span key={t.id} className="sd-board-crumbs__item">
              <button type="button" className="sd-board-crumbs__link" onClick={t.onOpen}>
                {t.name}
              </button>
              <span className="sd-board-crumbs__sep" aria-hidden="true">
                /
              </span>
            </span>
          ))}
          {renamingTitle ? (
            <TitleInput
              value={title}
              onDone={(v) => {
                setRenamingTitle(false);
                if (v && v !== title) onRename(v);
              }}
              onCancel={() => setRenamingTitle(false)}
            />
          ) : (
            <button type="button" className="sd-board-crumbs__title" title="Double-click to rename" onDoubleClick={() => setRenamingTitle(true)} onKeyDown={(e) => e.key === 'Enter' && setRenamingTitle(true)}>
              {title}
            </button>
          )}
        </nav>
        <button type="button" className="sd-board-chrome__pin" data-on={pinned || undefined} aria-pressed={pinned} onClick={() => setPinned((x) => !x)} title={pinned ? 'Let the top bar hide (⌘.)' : 'Keep the top bar shown (⌘.)'}>
          {pinned ? 'Shown' : 'Keep shown'}
        </button>
        {end}
      </header>

      {found?.hits.map((id, i) => {
        const b = view.boxes.get(id);
        if (!b) return null;
        const p = toScreen({ x: b.x, y: b.y });
        return <span key={id} className="sd-board-find-hit" data-current={i === findAt || undefined} style={{ left: p.x - 6, top: p.y - 6, width: b.w * K + 12, height: b.h * K + 12 }} />;
      })}
      {proposal &&
        [...proposal.marks].map(([id, mark]) => {
          const b = view.boxes.get(id);
          if (!b || view.hidden.has(id)) return null;
          const p = toScreen({ x: b.x, y: b.y });
          return (
            <span key={id} className="sd-board-proposed" data-mark={mark} style={{ left: p.x - 6, top: p.y - 6, width: b.w * K + 12, height: b.h * K + 12 }}>
              <span className="sd-board-proposed__tag">{mark === 'added' ? 'New' : mark === 'moved' ? 'Moved' : mark === 'removed' ? 'Removed' : 'Changed'}</span>
            </span>
          );
        })}
      {cites.map(({ id }) => {
        const b = view.boxes.get(view.hidden.has(id) ? shownAs(doc, id, view.hidden) : id);
        if (!b) return null;
        const p = toScreen({ x: b.x, y: b.y });
        return <span key={id} className="sd-board-cite" data-current={citeHover === id || undefined} style={{ left: p.x - 6, top: p.y - 6, width: b.w * K + 12, height: b.h * K + 12 }} />;
      })}
      <AnimatePresence>
        {find && (
          <BoardFind
            query={find}
            onChange={setFind}
            facets={facets}
            hits={found?.hits.length ?? 0}
            at={findAt}
            onStep={stepFind}
            onSelectAll={() => found && select(found.hits)}
            onClose={() => {
              setFind(null);
              root.current?.focus({ preventScroll: true });
            }}
            focusKey={findFocus}
          />
        )}
      </AnimatePresence>

      {agents && renderComposer && (
        <BoardPrompt
          dock={dock}
          shown={pinned || nearBottom}
          state={agent.state}
          onDismiss={agent.dismiss}
          panel={
            agent.state.status === 'answer' ? (
              <BoardAnswerCard
                question={agent.state.question}
                text={agent.state.text}
                cites={cites}
                onHover={setCiteHover}
                onShow={(id) => {
                  const shown = view.hidden.has(id) ? shownAs(doc, id, view.hidden) : id;
                  const b = view.boxes.get(shown);
                  if (b) fitTo(b, Math.max(cam.z, 1));
                  select([shown]);
                }}
                onClose={agent.dismiss}
              />
            ) : proposal && agent.state.status === 'proposal' ? (
              <BoardProposalCard
                summary={agent.state.form.summary}
                steps={proposal.steps}
                note={agent.state.note}
                onAccept={acceptProposal}
                onDismiss={agent.dismiss}
                onAdjust={() => dock.current?.querySelector<HTMLElement>('textarea, [contenteditable="true"], input[type="text"]')?.focus()}
              />
            ) : null
          }
          composer={renderComposer((text, options) => {
            promptAt.current = viewCentre();
            const focus = [...selection];
            agent.submit(
              text,
              {
                board: title,
                elements: doc.elements.filter((x) => x.kind !== 'comment').length,
                selected: selection.length,
                read: () => readBoard(board.read() ?? doc, { board: title, focus, sourceOf }),
              },
              options,
            );
          })}
        />
      )}

      <AnimatePresence>
        {agent.state.status === 'results' && (
          <BoardResults
            key={`${resultsPlace}`}
            place={resultsPlace}
            query={agent.state.query}
            total={agent.state.total}
            items={agent.state.items}
            onBoard={onBoardUrls}
            onAdd={(items) => putMedia(items, viewCentre(), items.length > 1 && agent.state.status === 'results' ? agent.state.query : undefined, true)}
            onPlace={(place) => {
              setResultsPlace(place);
              try {
                localStorage.setItem(PLACE_KEY, place);
              } catch {
                // kept for this visit only
              }
            }}
            onClose={agent.dismiss}
          />
        )}
      </AnimatePresence>

      <div className="sd-board__tools">
        <BoardToolbar tool={tool} onTool={setTool} shown={shown} onNotReady={(label) => onNotice(`${label} is coming next.`)} />
      </div>

      {minimap && <Minimap boxes={[...view.boxes.values()]} cam={cam} k={K} size={size} onCentre={(p) => setCam((c) => ({ ...c, x: size.w / 2 - p.x * K, y: size.h / 2 - p.y * K }))} />}

      <div className="sd-board-zoom">
        <HintButton
          label={doc.settings.snap ? "Snapping on: click to turn off (⌘')" : "Snapping off: click to turn on (⌘')"}
          placement="above"
          className="sd-board-zoom__snap"
          aria-pressed={doc.settings.snap}
          data-on={doc.settings.snap || undefined}
          onClick={toggleSnap}
        >
          <MagnetGlyph />
        </HintButton>
        <button ref={zoomButton} type="button" className="sd-board-zoom__button" aria-haspopup="menu" aria-expanded={zoomMenu} onClick={() => setZoomMenu((x) => !x)}>
          {Math.round(cam.z * 100)}%
          <ChevronGlyph />
        </button>
        <Menu open={zoomMenu} onClose={() => setZoomMenu(false)} anchorRef={zoomButton} placement="bottom-end" offset={8} width={220}>
          <MenuItem label={<Keyed label="Zoom in" keys="⌘+" />} onSelect={() => zoomAt(cam.z * 1.25)} />
          <MenuItem label={<Keyed label="Zoom out" keys="⌘−" />} onSelect={() => zoomAt(cam.z / 1.25)} />
          <MenuItem label={<Keyed label="Zoom to 100%" keys="⌘0" />} onSelect={() => zoomAt(1)} />
          <MenuItem label={<Keyed label="Zoom to fit" keys="⇧1" />} onSelect={fitAll} />
          <MenuItem label={<Keyed label="Find on the board" keys="⌘F" />} onSelect={openFind} />
          <MenuDivider />
          <MenuOption role="menuitemcheckbox" title={<Keyed label="Snap to elements" keys="⌘'" />} checked={doc.settings.snap} onSelect={toggleSnap} />
          <MenuOption role="menuitemcheckbox" title="Minimap" checked={minimap} onSelect={() => setMinimap((x) => !x)} />
          <MenuOption role="menuitemcheckbox" title={<Keyed label="Keep top bar shown" keys="⌘." />} checked={pinned} onSelect={() => setPinned((x) => !x)} />
        </Menu>
      </div>

      <span ref={menuAnchor} className="sd-board__menu-anchor" style={{ left: menu?.x ?? 0, top: menu?.y ?? 0 }} />
      <Menu open={!!menu} onClose={() => setMenu(null)} anchorRef={menuAnchor} placement="bottom-start" offset={2} width={230}>
        {menu?.kind === 'selection' && (
          <>
            <MenuItem label={<Keyed label="Copy" keys="⌘C" />} onSelect={() => document.execCommand('copy')} />
            <MenuItem label={<Keyed label="Duplicate" keys="⌘D" />} onSelect={duplicate} />
            {(tied || tidyable) && <MenuDivider />}
            {tied && <MenuItem label="Select everything tied" icon={<SelectTiedGlyph />} onSelect={selectTied} />}
            {tidyable && <MenuItem label="Tidy up" icon={<TidyGlyph />} onSelect={tidyUp} />}
            <MenuDivider />
            {selection.length > 1 && <MenuItem label={<Keyed label="Group" keys="⌘G" />} onSelect={group} />}
            {selection.some((id) => view.els.get(id)?.kind === 'group') && <MenuItem label={<Keyed label="Ungroup" keys="⇧⌘G" />} onSelect={ungroup} />}
            {canTurnIntoCollection(doc, selection) && (
              <MenuItem
                label="Turn into a collection"
                icon={<CollectionGlyph />}
                onSelect={() => {
                  const made = groupToCollectionOps(doc, selection);
                  commit(made.ops);
                  select(made.ids);
                }}
              />
            )}
            {canCollect(doc, selection) && (
              <MenuItem
                label="Make a collection"
                icon={<CollectionGlyph />}
                onSelect={() => {
                  const made = collectOps(doc, selection);
                  if (made) {
                    commit(made.ops);
                    select([made.id]);
                  }
                }}
              />
            )}
            {one?.kind === 'collection' && <MenuItem label={one.open ? 'Close the collection' : 'Open the collection'} onSelect={() => commit(one.open ? closeOps(doc, one.id) : openOps(doc, one.id))} />}
            {one?.kind === 'collection' && <MenuItem label="Rename…" onSelect={() => setLabelEdit({ kind: 'frame', id: one.id, value: one.name, at: { x: one.x + 14, y: one.y + 34 } })} />}
            {selection.some((id) => inCollection(view.els.get(id)!)) && <MenuItem label="Take out of the collection" onSelect={() => commit(takeOutOps(doc, selection))} />}
            {selection.some((id) => view.els.get(id)?.kind === 'collection') && <MenuItem label="Uncollect" onSelect={() => commit(uncollectOps(doc, selection))} />}
            <MenuItem label={<Keyed label="Bring to front" keys="⌥⌘]" />} onSelect={() => layer('front')} />
            <MenuItem label={<Keyed label="Bring forward" keys="⌘]" />} onSelect={() => layer('forward')} />
            <MenuItem label={<Keyed label="Send backward" keys="⌘[" />} onSelect={() => layer('backward')} />
            <MenuItem label={<Keyed label="Send to back" keys="⌥⌘[" />} onSelect={() => layer('back')} />
            <MenuDivider />
            {one && (
              <MenuItem
                label={one.label ? 'Change label…' : 'Label…'}
                icon={<LabelGlyph />}
                onSelect={() => {
                  const b = view.boxes.get(one.id)!;
                  setLabelEdit({ kind: 'element', id: one.id, value: one.label ?? '', at: { x: b.x + b.w / 2, y: b.y } });
                }}
              />
            )}
            <MenuItem label={<Keyed label="Delete" keys="⌫" />} icon={<TrashGlyph />} danger onSelect={deleteSelection} />
          </>
        )}
        {menu?.kind === 'link' && linkSel && (
          <>
            <MenuItem label="Arrow: none" onSelect={() => commit([{ op: 'patch', links: [{ id: linkSel.id, set: { arrow: 'none' } }] }])} />
            <MenuItem label="Arrow one way" onSelect={() => commit([{ op: 'patch', links: [{ id: linkSel.id, set: { arrow: 'end' } }] }])} />
            <MenuItem label="Arrow the other way" onSelect={() => commit([{ op: 'patch', links: [{ id: linkSel.id, set: { arrow: 'start' } }] }])} />
            <MenuItem label="Arrows at both ends" onSelect={() => commit([{ op: 'patch', links: [{ id: linkSel.id, set: { arrow: 'both' } }] }])} />
            <MenuDivider />
            <MenuItem label={linkSel.label ? 'Change label…' : 'Label…'} icon={<LabelGlyph />} onSelect={() => {
              const a = view.boxes.get(linkSel.from)!;
              const b = view.boxes.get(linkSel.to)!;
              setLabelEdit({ kind: 'link', id: linkSel.id, value: linkSel.label ?? '', at: curvePoint(linkCurve(linkSel, a, b), 0.5) });
            }} />
            <MenuItem label="Delete" icon={<TrashGlyph />} danger onSelect={deleteSelection} />
          </>
        )}
        {menu?.kind === 'canvas' && (
          <>
            <MenuItem
              label={<Keyed label="Paste here" keys="⌘V" />}
              onSelect={() => {
                const at = { x: (menu.x - cam.x) / K, y: (menu.y - cam.y) / K };
                if (clip.current) {
                  const d = board.read()!;
                  const roots = clip.current.elements.filter((e) => !e.parentId);
                  const box = unionBox(roots.map((e) => ({ x: e.x, y: e.y, w: e.w, h: e.h })));
                  const { ops, ids } = pasteOps(d, clip.current, at.x - box.x - box.w / 2, at.y - box.y - box.h / 2);
                  commit(ops);
                  select(ids);
                } else onNotice('Nothing copied from a board yet. ⌘V pastes links and text.');
              }}
            />
            <MenuItem label={<Keyed label="Select all" keys="⌘A" />} onSelect={() => select(doc.elements.filter((e) => !e.parentId).map((e) => e.id))} />
            <MenuDivider />
            <MenuItem label={<Keyed label="Zoom to fit" keys="⇧1" />} onSelect={fitAll} />
            <MenuOption role="menuitemcheckbox" title="Snap to elements" checked={doc.settings.snap} onSelect={toggleSnap} />
          </>
        )}
      </Menu>

      {focusEl?.kind === 'media' && <FocusPlayer element={focusEl} onClose={() => setFocusPlay(null)} />}
    </div>
  );
}

/** The ops that move `ids` from where they were in `base` to where they are in `now`. */
function moveOpsFrom(base: BoardDoc, now: BoardDoc, ids: string[]): BoardOp[] {
  const a = base.elements.find((e) => e.id === outermost(base, ids)[0]);
  const b = a && now.elements.find((e) => e.id === a.id);
  if (!a || !b) return [];
  return moveOps(base, ids, b.x - a.x, b.y - a.y);
}

function Keyed({ label, keys }: { label: string; keys: string }) {
  return (
    <span className="sd-board-keyed">
      <span>{label}</span>
      <span className="sd-board-keyed__keys">{keys}</span>
    </span>
  );
}

function LabelBubble({ at, text }: { at: Point; text: string }) {
  return (
    <span className="sd-board-label" role="tooltip" style={{ left: at.x, top: at.y - 10 }}>
      {text}
    </span>
  );
}

function LinkBar({ at, link, onArrow, onLabel, onDelete }: { at: Point; link: BoardLink; onArrow: () => void; onLabel: () => void; onDelete: () => void }) {
  return (
    <div className="sd-board-linkbar" style={{ left: at.x, top: at.y - 22 }} role="toolbar" aria-label="Tie">
      <button type="button" className="sd-board-linkbar__button" onClick={onArrow} title={link.arrow === 'none' ? 'Add an arrow' : link.arrow === 'end' ? 'Point the other way' : link.arrow === 'start' ? 'Arrows at both ends' : 'No arrows'} aria-label="Arrow">
        <ArrowEndGlyph arrow={link.arrow} />
      </button>
      <button type="button" className="sd-board-linkbar__button" onClick={onLabel} title="Label" aria-label="Label">
        <LabelGlyph />
      </button>
      <button type="button" className="sd-board-linkbar__button" onClick={onDelete} title="Delete the tie" aria-label="Delete">
        <TrashGlyph />
      </button>
    </div>
  );
}

function LabelEditor({ edit, at, onDone, onCancel }: { edit: LabelEdit; at: Point; onDone: (v: string) => void; onCancel: () => void }) {
  const [value, setValue] = useState(edit.value);
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  const placeholder = edit.kind === 'link' ? 'Label the tie' : edit.kind === 'frame' ? 'Frame name' : 'A label, shown on hover';
  return (
    <div className="sd-board-label-edit" style={{ left: at.x, top: at.y - (edit.kind === 'frame' ? 26 : 14) }}>
      <input
        ref={input}
        className="sd-board-label-edit__input"
        value={value}
        maxLength={80}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') onDone(value);
          if (e.key === 'Escape') onCancel();
        }}
        onBlur={() => onDone(value)}
      />
    </div>
  );
}

/** The minimap: every element as a block, the view as a frame; click or drag to move there. */
function Minimap({ boxes, cam, k, size, onCentre }: { boxes: Box[]; cam: Camera; k: number; size: { w: number; h: number }; onCentre: (p: Point) => void }) {
  const viewBox = { x: -cam.x / k, y: -cam.y / k, w: size.w / k, h: size.h / k };
  const all = unionBox([...boxes, viewBox]);
  const W = 184;
  const H = 120;
  const s = Math.min(W / (all.w || 1), H / (all.h || 1));
  const ox = (W - all.w * s) / 2 - all.x * s;
  const oy = (H - all.h * s) / 2 - all.y * s;
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onCentre({ x: (e.clientX - r.left - ox) / s, y: (e.clientY - r.top - oy) / s });
  };
  return (
    <svg
      className="sd-board-minimap"
      width={W}
      height={H}
      role="img"
      aria-label="Minimap"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={(e) => e.buttons === 1 && move(e)}
    >
      {boxes.map((b, i) => (
        <rect key={i} x={b.x * s + ox} y={b.y * s + oy} width={Math.max(1, b.w * s)} height={Math.max(1, b.h * s)} rx={1} className="sd-board-minimap__el" />
      ))}
      <rect x={viewBox.x * s + ox} y={viewBox.y * s + oy} width={viewBox.w * s} height={viewBox.h * s} rx={2} className="sd-board-minimap__view" />
    </svg>
  );
}

/** A video enlarged over the board, playing. */
function FocusPlayer({ element, onClose }: { element: Extract<BoardElement, { kind: 'media' }>; onClose: () => void }) {
  const target = embedTarget(element.media.url);
  const portrait = target.shape === 'portrait';
  if (!target.player) return null;
  return (
    <div className="sd-board-focus" role="dialog" aria-label={element.media.title} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sd-board-focus__frame" data-portrait={portrait || undefined}>
        <iframe src={target.player.autoplay ?? target.player.src} title={element.media.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
      </div>
      <p className="sd-board-focus__title">{element.media.title}</p>
      <button type="button" className="sd-board-focus__close" onClick={onClose} aria-label="Close">
        Close
      </button>
    </div>
  );
}

/**
 * The dot grid. Its spacing doubles or halves with the zoom so the dots
 * stay 16 to 32 px apart on screen: the finer set fades in as it opens up
 * and out as it closes, over the coarser set (every other dot), so dots
 * never jump.
 */
function gridStyle(cam: Camera, K: number): CSSProperties {
  let step = 22;
  while (step * K < 16) step *= 2;
  while (step * K >= 32) step /= 2;
  const s = step * K;
  const fade = Math.round(Math.min(1, Math.max(0, (s - 16) / 16)) * 100);
  const dot = (colour: string) => `radial-gradient(circle, ${colour} 1.1px, transparent 1.4px)`;
  return {
    backgroundImage: `${dot('var(--sd-board-dot)')}, ${dot(`color-mix(in srgb, var(--sd-board-dot) ${fade}%, transparent)`)}`,
    backgroundSize: `${s * 2}px ${s * 2}px, ${s}px ${s}px`,
    backgroundPosition: `${cam.x - s}px ${cam.y - s}px, ${cam.x - s / 2}px ${cam.y - s / 2}px`,
  };
}

/** The board's name in the top bar, being renamed: Enter or leaving keeps it, Escape doesn't. */
function TitleInput({ value, onDone, onCancel }: { value: string; onDone: (v: string) => void; onCancel: () => void }) {
  const [text, setText] = useState(value);
  const input = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useLayoutEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  const finish = (keep: boolean) => {
    if (done.current) return;
    done.current = true;
    if (keep) onDone(text.trim());
    else onCancel();
  };
  return (
    <input
      ref={input}
      className="sd-board-crumbs__input"
      value={text}
      maxLength={120}
      aria-label="Board name"
      size={Math.max(8, text.length + 1)}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') finish(true);
        if (e.key === 'Escape') finish(false);
      }}
      onBlur={() => finish(true)}
    />
  );
}
