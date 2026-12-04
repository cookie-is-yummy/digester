import type { EmbedItem } from '../components/embed/types';

/*
 * A board, as the app keeps it (A-010, Proposed): a whiteboard of elements
 * (media, text, shapes, frames, groups; pen paths, freehand strokes,
 * collections and comments next) that the person can tie together with
 * links. A board's name and project are the workspace's (a session of kind
 * 'board', workspace/types.ts), so it's listed in Recents and in its project
 * like a chat; what's on it is kept here, under the same id.
 *
 * Draft: the shapes follow A-010's sketch and move to
 * docs/03-data-contract.md › Boards once it's accepted. Everything here is
 * the person's own (core data): changed only by what they do, or by an
 * agent's proposal they accepted. Coordinates are board units (one unit is a
 * pixel at 100%); x and y are the top-left corner before rotation.
 */

export type BoardSide = 'top' | 'right' | 'bottom' | 'left';

/** Who put it there. */
export type BoardActor = 'user' | 'agent';

export type BoardElementKind = 'media' | 'file' | 'text' | 'shape' | 'path' | 'stroke' | 'frame' | 'collection' | 'group' | 'comment';

/** How an element looks; each kind reads the parts it uses. Colours are CSS colours. */
export type BoardStyle = {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  /** A rectangle's (or a card's) corner rounding. */
  radius?: number;
  /** Text: its colour, size, typeface and alignment. */
  color?: string;
  fontSize?: number;
  font?: 'sans' | 'serif';
  align?: 'left' | 'center' | 'right';
};

type ElementBase = {
  id: string;
  /** The frame, group or collection it's in; null at the top. */
  parentId: string | null;
  /** Its place in the stacking order (a fractional index: later is on top). */
  order: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** In degrees, clockwise, about its centre. */
  rotation: number;
  /** The person's name for it, shown after a short hover; part of how an agent describes it, not all of it. */
  label?: string;
  style?: BoardStyle;
  createdBy: BoardActor;
  createdAt: string;
  updatedAt: string;
};

/**
 * Something from the person's media: a video, reel, post, song or article.
 * A library item's link, title and thumbnail reference (A-007: thumbnails
 * load from the platform or the device, never copied to our server). Once
 * items are in the store, `itemId` points to it.
 */
export type BoardMedia = Pick<EmbedItem, 'url' | 'title' | 'image' | 'source' | 'duration' | 'views'> & {
  itemId?: string;
  /** Words the person selected from it (a quote, an excerpt): their own data. */
  excerpt?: string;
};

export type MediaElement = ElementBase & { kind: 'media'; media: BoardMedia };
/** A file the person dropped in; the file itself stays on the device (`fileRef`). */
export type FileElement = ElementBase & { kind: 'file'; file: { ref: string; name: string; type: string; size: number } };
/** Text, as typed; line breaks kept. */
export type TextElement = ElementBase & { kind: 'text'; text: string };

export type ShapeKind = 'rect' | 'ellipse' | 'triangle' | 'diamond' | 'line' | 'arrow';
/**
 * A shape, with optional text inside. A line or arrow runs corner to
 * corner of its box: top-left to bottom-right, unless flipped.
 */
export type ShapeElement = ElementBase & { kind: 'shape'; shape: ShapeKind; text?: string; flipX?: boolean; flipY?: boolean };

/**
 * A point of a vector path as fractions of its box (0 to 1, so resizing
 * scales it), with its Bézier handles relative to the point, in the same
 * fractions. A point with no handles is a corner.
 */
export type PathPoint = { x: number; y: number; in?: { x: number; y: number }; out?: { x: number; y: number } };
export type PathElement = ElementBase & { kind: 'path'; points: PathPoint[]; closed: boolean };
/** A freehand drawing: the points as drawn (fractions of its box, with the pen's pressure if it had one), and how much it's smoothed (0: as drawn). */
export type StrokeElement = ElementBase & { kind: 'stroke'; points: [number, number, number?][]; smoothing: number };

/** A Figma-style frame: a named container whose children move with it and are clipped to it. */
export type FrameElement = ElementBase & { kind: 'frame'; name: string };
/**
 * Media gathered into a stack (the person's pick, or a search result:
 * `query`). Closed, it's a stack the size of a card and what's in it is
 * hidden (ties to those are drawn to the stack, with a count). Open, it's
 * a sheet with what's in it laid out in a grid.
 */
export type CollectionElement = ElementBase & { kind: 'collection'; name: string; query?: string; open?: boolean };
/** Elements that move and select together. Its box is worked out from its children. */
export type GroupElement = ElementBase & { kind: 'group' };
export type CommentElement = ElementBase & { kind: 'comment'; thread: { by: BoardActor; text: string; at: string }[] };

export type BoardElement =
  | MediaElement
  | FileElement
  | TextElement
  | ShapeElement
  | PathElement
  | StrokeElement
  | FrameElement
  | CollectionElement
  | GroupElement
  | CommentElement;

/** Where a tie's arrows are: none, at `to` (end), at `from` (start), or both. */
export type BoardArrow = 'none' | 'end' | 'start' | 'both';

/** The order a tie's arrow button steps through: one way, the other, then both. */
export const ARROW_STEPS: readonly BoardArrow[] = ['none', 'end', 'start', 'both'];

/**
 * A tie between two elements (frames and groups included): undirected
 * unless it has an arrow, optionally labelled. A side that isn't set is
 * chosen from where the two are, and changes as they move.
 */
export type BoardLink = {
  id: string;
  from: string;
  to: string;
  fromSide?: BoardSide;
  toSide?: BoardSide;
  arrow: BoardArrow;
  label?: string;
  createdBy: BoardActor;
  createdAt: string;
};

export type BoardSettings = {
  /** Snap to other elements' edges and centres while moving and resizing. */
  snap: boolean;
};

/** What's on one board. Its name and project are the workspace's. */
export type BoardDoc = {
  id: string;
  elements: BoardElement[];
  links: BoardLink[];
  settings: BoardSettings;
  updatedAt: string;
};

/** A partial element: only the fields that change. */
export type ElementPatch = { id: string; set: Partial<Omit<BoardElement, 'id' | 'kind'>> & Record<string, unknown> };
export type LinkPatch = { id: string; set: Partial<Omit<BoardLink, 'id'>> };

/**
 * One step of a change. `put` adds or replaces whole elements and links;
 * `patch` changes some of their fields; `remove` takes them away. Removing
 * an element doesn't reach its links or children by itself: the change
 * names them too, so it can be undone exactly.
 */
export type BoardOp =
  | { op: 'put'; elements?: BoardElement[]; links?: BoardLink[] }
  | { op: 'patch'; elements?: ElementPatch[]; links?: LinkPatch[] }
  | { op: 'remove'; elements?: string[]; links?: string[] }
  | { op: 'settings'; settings: Partial<BoardSettings> };

/** A change to one board, as kept and sent. Ids are made by the app, so a change can be sent again safely. */
export type BoardChange = {
  changeId: string;
  boardId: string;
  by: BoardActor;
  at: string;
  ops: BoardOp[];
};

/**
 * Where boards are kept: this device for now (stores.ts); the backend
 * later, with the same calls.
 */
export type BoardStore = {
  /** Every board's contents, for the Boards page's previews. */
  list: () => Promise<BoardDoc[]>;
  /** One board; an empty one if nothing's on it yet. */
  load: (id: string) => Promise<BoardDoc>;
  apply: (change: BoardChange) => Promise<void>;
  /** Everything on a board goes (when its workspace entry is deleted). */
  remove: (id: string) => Promise<void>;
  /** A copy of what's on `fromId` under `toId` (Duplicate). */
  copy?: (fromId: string, toId: string) => Promise<void>;
  /** Saves now what hasn't been saved (the board is left), for a store that saves at regular points (server.ts). */
  flush?: (id: string) => Promise<void>;
  /** Tells of each save that failed, and of the next that worked; returns a function that stops it. */
  saves?: (onSave: (save: BoardSave) => void) => () => void;
};

/** A save of a whole board to the server: kept, or not and why (in the server's words). */
export type BoardSave = { boardId: string; ok: true } | { boardId: string; ok: false; error: string };
