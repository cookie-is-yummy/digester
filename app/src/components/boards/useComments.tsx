import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { removeOps } from '../../boards/changes';
import { makeElement } from '../../boards/edit';
import type { Point } from '../../boards/geometry';
import type { BoardDoc, CommentElement } from '../../boards/types';
import type { BoardController, BoardGesture } from '../../boards/useBoard';
import { relativeDay } from '../../workspace/projects';
import { DialogCloseGlyph } from '../rules/glyphs';
import { TrashGlyph } from './glyphs';
import type { BoardToolId } from './tools';
import './Comments.css';

/*
 * Comments: pins on the board, at screen scale, each holding a thread
 * (the person's messages, and the agent's once it can read the board).
 * With the comment tool, a click anywhere starts one; it's made when its
 * first message is posted. Click a pin to open its thread; drag it to
 * move it. Comments aren't selected, styled or tidied with the rest.
 */

export type CommentDeps = {
  board: BoardController;
  doc: BoardDoc | null;
  tool: BoardToolId;
  toScreen: (p: Point) => Point;
  setTool: (t: BoardToolId) => void;
  root: RefObject<HTMLDivElement | null>;
};

/** The open thread: a comment's, or a new one at a point (not made until posted). */
type Open = { id: string } | { id: null; at: Point };

type PinDrag =
  | { type: 'pin'; id: string; start: { x: number; y: number }; from: Point; gesture: BoardGesture; moved: boolean }
  // A press with the comment tool: the new thread opens on release, so its reply box keeps the focus.
  | { type: 'new'; at: Point };

const comments = (doc: BoardDoc | null) => (doc?.elements ?? []).filter((e): e is CommentElement => e.kind === 'comment');

export function useComments({ board, doc, tool, toScreen, setTool, root }: CommentDeps) {
  const [open, setOpen] = useState<Open | null>(null);
  const drag = useRef<PinDrag | null>(null);
  const zoom = useRef(1);

  // A thread whose comment went (undone, deleted) closes.
  const openComment = open?.id ? comments(doc).find((c) => c.id === open.id) : undefined;
  useEffect(() => {
    if (open?.id && !openComment) setOpen(null);
  }, [open, openComment]);
  // Leaving the comment tool drops a thread not yet started.
  useEffect(() => {
    if (tool !== 'comment') setOpen((o) => (o && !o.id ? null : o));
  }, [tool]);

  /** A press: on a pin (any tool but the hand), or anywhere with the comment tool. Returns whether it was taken. */
  const down = (ev: React.PointerEvent, p: Point, target: HTMLElement): boolean => {
    if (!doc) return false;
    const pin = target.closest('[data-comment]')?.getAttribute('data-comment');
    if (pin) {
      const c = comments(doc).find((x) => x.id === pin);
      if (!c) return false;
      // Screen pixels per board unit, from two points a unit apart.
      const a = toScreen({ x: 0, y: 0 });
      const b = toScreen({ x: 1, y: 0 });
      zoom.current = b.x - a.x || 1;
      drag.current = { type: 'pin', id: pin, start: { x: ev.clientX, y: ev.clientY }, from: { x: c.x, y: c.y }, gesture: board.begin(), moved: false };
      return true;
    }
    if (open) setOpen(null);
    if (tool !== 'comment') return false;
    drag.current = { type: 'new', at: p };
    return true;
  };

  const move = (ev: React.PointerEvent): boolean => {
    const g = drag.current;
    if (!g) return false;
    if (g.type === 'new') return true;
    const dx = ev.clientX - g.start.x;
    const dy = ev.clientY - g.start.y;
    if (!g.moved && Math.hypot(dx, dy) < 4) return true;
    g.moved = true;
    g.gesture.update([{ op: 'patch', elements: [{ id: g.id, set: { x: g.from.x + dx / zoom.current, y: g.from.y + dy / zoom.current } }] }]);
    return true;
  };

  const up = (): boolean => {
    const g = drag.current;
    if (!g) return false;
    drag.current = null;
    if (g.type === 'new') {
      setOpen({ id: null, at: g.at });
      return true;
    }
    if (g.moved) {
      const now = board.read();
      const c = now?.elements.find((e) => e.id === g.id);
      g.gesture.commit(c ? [{ op: 'patch', elements: [{ id: g.id, set: { x: c.x, y: c.y } }] }] : []);
    } else {
      g.gesture.cancel();
      // A click: open its thread (or close it, if it's the one open).
      setOpen((o) => (o?.id === g.id ? null : { id: g.id }));
    }
    return true;
  };

  /** Escape: closes the thread, then leaves the comment tool. */
  const key = (e: KeyboardEvent): boolean => {
    if (e.key !== 'Escape') return false;
    if (open) setOpen(null);
    else if (tool === 'comment') setTool('select');
    else return false;
    return true;
  };

  const keyRef = useRef(key);
  keyRef.current = key;

  const post = (text: string) => {
    if (!doc || !open) return;
    const message = { by: 'user' as const, text, at: new Date().toISOString() };
    if (open.id !== null) {
      const id = open.id;
      const c = comments(doc).find((x) => x.id === id);
      if (c) board.commit([{ op: 'patch', elements: [{ id: c.id, set: { thread: [...c.thread, message] } }] }]);
      return;
    }
    const c = makeElement(doc, { kind: 'comment', x: open.at.x, y: open.at.y, w: 0, h: 0, thread: [message] });
    board.commit([{ op: 'put', elements: [c] }]);
    setOpen({ id: c.id });
  };

  const remove = () => {
    if (!doc || !open) return;
    if (open.id !== null) board.commit(removeOps(doc, [open.id]));
    setOpen(null);
  };

  const pins = comments(doc);
  const draft = open && open.id === null ? open.at : undefined;
  const at = draft ?? openComment;
  const layer: ReactNode = (
    <>
      {pins.map((c) => {
        const s = toScreen(c);
        return (
          <button
            key={c.id}
            type="button"
            className="sd-board-pin"
            data-comment={c.id}
            data-open={open?.id === c.id || undefined}
            data-agent={c.thread[0]?.by === 'agent' || undefined}
            style={{ left: s.x, top: s.y }}
            // A click opens the thread and its reply box takes the keys, not the pin.
            onMouseDown={(e) => e.preventDefault()}
            aria-label={`Comment, ${c.thread.length} ${c.thread.length === 1 ? 'message' : 'messages'}`}
          >
            <span className="sd-board-pin__count">{c.thread.length}</span>
          </button>
        );
      })}
      {draft && <span className="sd-board-pin sd-board-pin--new" style={{ left: toScreen(draft).x, top: toScreen(draft).y }} aria-hidden="true" />}
      {at && <CommentThread key={open?.id ?? 'new'} at={toScreen(at)} thread={openComment?.thread ?? []} onPost={post} onDelete={remove} onClose={() => setOpen(null)} root={root} />}
    </>
  );

  return { down, move, up, keyRef, layer };
}

type ThreadProps = {
  at: Point;
  thread: CommentElement['thread'];
  onPost: (text: string) => void;
  onDelete: () => void;
  onClose: () => void;
  root: RefObject<HTMLDivElement | null>;
};

/** A comment's thread, beside its pin: the messages, and a box to reply in (Enter posts, Shift+Enter is a new line). */
function CommentThread({ at, thread, onPost, onDelete, onClose, root }: ThreadProps) {
  const [draft, setDraft] = useState('');
  const box = useRef<HTMLElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);

  // Beside the pin, kept inside the board.
  useLayoutEffect(() => {
    const r = root.current?.getBoundingClientRect();
    const b = box.current?.getBoundingClientRect();
    if (!r || !b) return;
    let left = at.x + 40;
    if (left + b.width > r.width - 12) left = at.x - 12 - b.width;
    const top = Math.max(12, Math.min(at.y - 30, r.height - b.height - 12));
    setPlace({ left: Math.max(12, left), top });
  }, [at.x, at.y, root, thread.length]);

  useEffect(() => {
    input.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [thread.length]);

  // The reply box grows with what's typed, up to a few lines.
  useLayoutEffect(() => {
    const t = input.current;
    if (!t) return;
    t.style.height = 'auto';
    t.style.height = `${Math.min(t.scrollHeight, 120)}px`;
  }, [draft]);

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    onPost(text);
    setDraft('');
  };

  return (
    <section
      ref={box}
      className="sd-comment"
      data-board-control
      aria-label="Comment"
      style={place ?? { left: at.x + 40, top: at.y - 30, opacity: 0 }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="sd-comment__head">
        <span className="sd-comment__title">{thread.length ? 'Comment' : 'New comment'}</span>
        {thread.length > 0 && (
          <button type="button" className="sd-comment__icon" aria-label="Delete the comment" title="Delete the comment" onClick={onDelete}>
            <TrashGlyph />
          </button>
        )}
        <button type="button" className="sd-comment__icon" aria-label="Close" title="Close (Esc)" onClick={onClose}>
          <DialogCloseGlyph />
        </button>
      </div>
      {thread.length > 0 && (
        <ol ref={list} className="sd-comment__thread">
          {thread.map((m, i) => (
            <li key={i} className="sd-comment__message">
              <div className="sd-comment__meta">
                <span className="sd-comment__who" data-agent={m.by === 'agent' || undefined}>
                  {m.by === 'agent' ? 'Agent' : 'You'}
                </span>
                <time dateTime={m.at}>{relativeDay(new Date(m.at))}</time>
              </div>
              <p className="sd-comment__text">{m.text}</p>
            </li>
          ))}
        </ol>
      )}
      <div className="sd-comment__reply">
        <textarea
          ref={input}
          className="sd-comment__input"
          rows={1}
          value={draft}
          placeholder={thread.length ? 'Reply' : 'Add a comment'}
          aria-label={thread.length ? 'Reply' : 'Add a comment'}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              onClose();
            }
          }}
        />
        <button type="button" className="sd-comment__send" aria-label="Post" title="Post (Enter)" disabled={!draft.trim()} onClick={send}>
          <SendGlyph />
        </button>
      </div>
    </section>
  );
}

function SendGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d="M7 11.5v-9M3 6.5l4-4 4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
