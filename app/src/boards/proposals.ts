import { ensureOk } from '../http';
import { PLATFORM_NAMES, type PlatformId } from '../components/embed/platforms';
import type { AgentOptions } from './answers';
import { applyOps, newBoardId, removeOps, withDescendants } from './changes';
import { collectOps } from './collections';
import { makeElement, moveOps, outermost, selectionBox } from './edit';
import { elementBounds, unionBox, type Box, type Point } from './geometry';
import { SOFT } from './palette';
import { nameOf, type BoardReading, type ReadKey } from './reading';
import { clearOf, tidyOps } from './ties';
import type { BoardDoc, BoardElement, BoardLink, BoardOp } from './types';

/*
 * The agent that changes a board (A-010, "Prompt": change). It never changes
 * the board itself: it gets the request and the board's reading
 * (reading.ts), and fills in a proposal, a short list of steps from a fixed
 * set, naming things by their refs. Here the proposal is checked against
 * the reading (refs it read, kinds each step can take, lengths), turned
 * into the board's own changes by code, and shown on the board for the
 * person to accept or dismiss (AGENTS.md rule 6). What it adds is marked
 * as the agent's. Since search-loop A-055 it may also rewrite a note,
 * rename a frame or collection, move things beside another or into a
 * frame, recolour notes and shapes, and remove things and ties it names:
 * at most REMOVE_MOST things a proposal with what they hold, never
 * everything that was read. Each accepted proposal is one undo step.
 *
 * As a request to the backend:
 *
 *   POST { "request": "…", "reading": { … }, "options": { "model": "…" }, "earlier": { summary, steps } }
 *   200  { "summary": "…", "steps": [ { "do": "frame", "name": "…", "items": ["e1", "e2"] }, … ] }
 *
 * `earlier` (search-loop A-056): the proposal on screen, not yet accepted,
 * with its refs as they were sent; the request then adjusts it, and the
 * whole proposal comes back.
 */

export type ProposalStep =
  /** A note, beside `near` (or in view), tied to `tieTo`. */
  | { do: 'note'; text: string; near?: string; tieTo?: string[] }
  /** A tie between two things. */
  | { do: 'tie'; from: string; to: string; label?: string; arrow?: 'end' | 'start' | 'both' }
  /** A new frame holding these, laid out in a grid. */
  | { do: 'frame'; name: string; items: string[] }
  /** A new collection of these media. */
  | { do: 'collect'; name: string; items: string[] }
  /** A label on one thing. */
  | { do: 'label'; item: string; label: string }
  /** These tidied along their ties. */
  | { do: 'tidy'; items: string[] }
  /** A note's whole new text. */
  | { do: 'rewrite'; item: string; text: string }
  /** A frame's or a collection's new name. */
  | { do: 'rename'; item: string; name: string }
  /** These put beside one thing, or into a frame. */
  | { do: 'move'; items: string[]; beside?: string; into?: string }
  /** These taken off the board (with what they hold), and these ties undone. */
  | { do: 'remove'; items?: string[]; ties?: { from: string; to: string }[] }
  /** Notes and shapes given one of the board's soft colours, by name. */
  | { do: 'recolour'; items: string[]; colour: string };

/** What an agent proposes: steps that name things by refs (as it sends them) or, once checked, by ids. */
export type ProposalForm = { summary: string; steps: ProposalStep[] };

export type BoardChanger = (request: string, reading: BoardReading, options?: AgentOptions, earlier?: ProposalForm) => Promise<ProposalForm>;

/** How many things one proposal may take off a board, what they hold counted (A-055). */
export const REMOVE_MOST = 10;
const COLOURS = new Map(SOFT.map((c) => [c.name.toLowerCase(), c.value]));

const MAX_STEPS = 20;
const MAX_ITEMS = 60;
const LIMITS = { summary: 400, note: 1000, name: 60, label: 80 } as const;
const ARROWS = new Set(['end', 'start', 'both']);

const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

/**
 * Checks what an agent sent against the reading it was given: every ref one
 * it read, every step one it can take on those kinds. A step that doesn't
 * check out is left out; if none do, it's an error.
 */
export function toProposalForm(input: unknown, reading: BoardReading): ProposalForm {
  if (!input || typeof input !== 'object') throw new Error('The agent proposed nothing.');
  const o = input as Record<string, unknown>;
  const kinds = new Map(reading.items.map((i) => [i.ref, i.kind]));
  const tied = new Set(reading.ties.flatMap((t) => [`${t.from}>${t.to}`, `${t.to}>${t.from}`]));
  const ref = (v: unknown) => (typeof v === 'string' && kinds.has(v) ? v : undefined);
  const refs = (v: unknown, ok: (kind: string) => boolean = () => true) =>
    [...new Set((Array.isArray(v) ? v : []).map(ref).filter((r): r is string => !!r && ok(kinds.get(r)!)))].slice(0, MAX_ITEMS);
  const steps: ProposalStep[] = [];
  for (const raw of Array.isArray(o.steps) ? o.steps.slice(0, MAX_STEPS * 2) : []) {
    if (!raw || typeof raw !== 'object') continue;
    const s = raw as Record<string, unknown>;
    switch (s.do) {
      case 'note': {
        const t = text(s.text, LIMITS.note);
        if (t) steps.push({ do: 'note', text: t, near: ref(s.near), tieTo: refs(s.tieTo).slice(0, 6) });
        break;
      }
      case 'tie': {
        const from = ref(s.from);
        const to = ref(s.to);
        if (from && to && from !== to)
          steps.push({ do: 'tie', from, to, label: text(s.label, LIMITS.label), arrow: ARROWS.has(s.arrow as string) ? (s.arrow as 'end') : undefined });
        break;
      }
      case 'frame': {
        const items = refs(s.items);
        const name = text(s.name, LIMITS.name);
        if (name && items.length) steps.push({ do: 'frame', name, items });
        break;
      }
      case 'collect': {
        const items = refs(s.items, (k) => k === 'media');
        const name = text(s.name, LIMITS.name);
        if (name && items.length > 1) steps.push({ do: 'collect', name, items });
        break;
      }
      case 'label': {
        const item = ref(s.item);
        const label = text(s.label, LIMITS.label);
        if (item && label) steps.push({ do: 'label', item, label });
        break;
      }
      case 'tidy': {
        const items = refs(s.items);
        if (items.length > 1) steps.push({ do: 'tidy', items });
        break;
      }
      case 'rewrite': {
        const item = ref(s.item);
        const t = text(s.text, LIMITS.note);
        if (item && t && kinds.get(item) === 'text') steps.push({ do: 'rewrite', item, text: t });
        break;
      }
      case 'rename': {
        const item = ref(s.item);
        const name = text(s.name, LIMITS.name);
        if (item && name && (kinds.get(item) === 'frame' || kinds.get(item) === 'collection')) steps.push({ do: 'rename', item, name });
        break;
      }
      case 'move': {
        const into = ref(s.into);
        const beside = ref(s.beside);
        const where = into && kinds.get(into) === 'frame' ? into : !into ? beside : undefined;
        const items = refs(s.items).filter((r) => r !== where);
        if (items.length && where) steps.push(where === into ? { do: 'move', items, into: where } : { do: 'move', items, beside: where });
        break;
      }
      case 'remove': {
        const items = refs(s.items);
        const ties = (Array.isArray(s.ties) ? s.ties : []).flatMap((t) => {
          const o = t && typeof t === 'object' ? (t as Record<string, unknown>) : {};
          return typeof o.from === 'string' && typeof o.to === 'string' && tied.has(`${o.from}>${o.to}`) ? [{ from: o.from, to: o.to }] : [];
        });
        if (items.length || ties.length) steps.push({ do: 'remove', ...(items.length ? { items } : {}), ...(ties.length ? { ties: ties.slice(0, REMOVE_MOST) } : {}) });
        break;
      }
      case 'recolour': {
        const items = refs(s.items, (k) => k === 'text' || k === 'shape');
        const colour = typeof s.colour === 'string' ? s.colour.trim().toLowerCase() : '';
        if (items.length && COLOURS.has(colour)) steps.push({ do: 'recolour', items, colour });
        break;
      }
      default:
        break;
    }
    if (steps.length >= MAX_STEPS) break;
  }
  if (!steps.length) throw new Error('The agent’s proposal had no changes it could make.');
  return { summary: text(o.summary, LIMITS.summary) ?? 'Proposed changes', steps };
}

/** The same proposal with refs turned into the board's ids. */
export function withIds(form: ProposalForm, key: ReadKey): ProposalForm {
  const id = (r: string) => key.idOf.get(r)!;
  const ids = (rs: string[]) => rs.map(id);
  return {
    summary: form.summary,
    steps: form.steps.map((s): ProposalStep => {
      switch (s.do) {
        case 'note':
          return { ...s, near: s.near && id(s.near), tieTo: s.tieTo && ids(s.tieTo) };
        case 'tie':
          return { ...s, from: id(s.from), to: id(s.to) };
        case 'label':
        case 'rewrite':
        case 'rename':
          return { ...s, item: id(s.item) };
        case 'move':
          return { ...s, items: ids(s.items), beside: s.beside && id(s.beside), into: s.into && id(s.into) };
        case 'remove':
          return { ...s, items: s.items && ids(s.items), ties: s.ties?.map((t) => ({ from: id(t.from), to: id(t.to) })) };
        default:
          return { ...s, items: ids(s.items) };
      }
    }),
  };
}

export function createHttpChanger({ url, headers }: { url: string; headers?: Record<string, string> }): BoardChanger {
  return async (request, reading, options, earlier) => {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ request, reading, options, ...(earlier ? { earlier } : {}) }) });
    await ensureOk(res);
    return toProposalForm(await res.json(), reading);
  };
}

// ——— Turning a proposal into changes ———

export type ProposalMark = 'added' | 'moved' | 'changed' | 'removed';

export type CompiledProposal = {
  ops: BoardOp[];
  /** The board as it would be. */
  after: BoardDoc;
  /** The board as it's shown until then: as it would be, with what would go still there (marked). */
  shown: BoardDoc;
  /** What each step would do to what's there now. */
  marks: Map<string, ProposalMark>;
  /** Ties it would add. */
  links: Set<string>;
  /** Each step in words, and whether it could be made. */
  steps: { text: string; ok: boolean }[];
};

/** Between the things a frame lays out, and around them. */
const GRID_GAP = 32;
const FRAME_PAD = 40;
/** Between a note and what it's beside. */
const NOTE_GAP = 56;
const NOTE_W = 260;

const tieLink = (from: string, to: string, extra: Partial<BoardLink> = {}): BoardLink => ({
  id: newBoardId('bln'),
  from,
  to,
  arrow: 'none',
  createdBy: 'agent',
  createdAt: new Date().toISOString(),
  ...extra,
});

/** How tall a note of this text comes out, roughly (15px text, 260 wide). */
const noteHeight = (t: string) => {
  const lines = t.split('\n').reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 30)), 0);
  return Math.max(40, 18 + lines * 21);
};

/**
 * Turns a checked proposal (with ids) into the board's changes, step by
 * step on the board as the steps before left it. A step that can't be made
 * (its things gone, or already as asked) is skipped and said so. What's new
 * is the agent's.
 */
export function compileProposal(doc: BoardDoc, form: ProposalForm, { inView }: { inView: Point }): CompiledProposal {
  let d = doc;
  const ops: BoardOp[] = [];
  const steps: CompiledProposal['steps'] = [];
  const has = (id: string | undefined): id is string => !!id && d.elements.some((e) => e.id === id && e.kind !== 'comment');
  const el = (id: string) => d.elements.find((e) => e.id === id)!;
  const name = (id: string) => {
    const e = el(id);
    const words = e.label ?? (e.kind === 'media' ? e.media.title : e.kind === 'text' ? e.text : e.kind === 'frame' || e.kind === 'collection' ? e.name : undefined);
    return words ? `“${words.length > 40 ? `${words.slice(0, 39)}…` : words}”` : nameOf({ ref: '', kind: e.kind, by: e.createdBy });
  };
  const add = (stepOps: BoardOp[]) => {
    ops.push(...stepOps);
    d = applyOps(d, stepOps);
  };
  // Movable things at the top of what they're in (not inside a collection), each once.
  const movable = (ids: readonly string[]) =>
    outermost(d, ids.filter(has)).filter((id) => {
      const p = el(id).parentId;
      return !p || el(p)?.kind !== 'collection';
    });

  let removed = 0;
  const said = (t: string, max = 40) => `“${t.length > max ? `${t.slice(0, max - 1)}…` : t}”`;
  for (const s of form.steps) {
    switch (s.do) {
      case 'rewrite': {
        const e = has(s.item) ? el(s.item) : null;
        if (!e || e.kind !== 'text') {
          steps.push({ text: `Rewrite a note as ${said(s.text)} (it’s gone)`, ok: false });
          break;
        }
        if (e.text === s.text) {
          steps.push({ text: `Rewrite ${said(e.text)} (it already says that)`, ok: false });
          break;
        }
        steps.push({ text: `Rewrite ${said(e.text)} as ${said(s.text, 80)}`, ok: true });
        add([{ op: 'patch', elements: [{ id: s.item, set: { text: s.text, h: Math.max(e.h, noteHeight(s.text)) } }] }]);
        break;
      }
      case 'rename': {
        const e = has(s.item) ? el(s.item) : null;
        if (!e || (e.kind !== 'frame' && e.kind !== 'collection')) {
          steps.push({ text: `Rename something to “${s.name}” (it’s gone)`, ok: false });
          break;
        }
        if (e.name === s.name) {
          steps.push({ text: `Rename ${said(e.name)} (it’s already called that)`, ok: false });
          break;
        }
        steps.push({ text: `Rename ${e.kind === 'frame' ? 'the frame' : 'the collection'} ${said(e.name)} to “${s.name}”`, ok: true });
        add([{ op: 'patch', elements: [{ id: s.item, set: { name: s.name } }] }]);
        break;
      }
      case 'move': {
        const where = s.into ?? s.beside;
        const items = movable(s.items).filter((id) => id !== where && !withDescendants(d, [id]).has(where ?? ''));
        if (!has(where) || !items.length) {
          steps.push({ text: `Move ${s.items.length === 1 ? 'something' : `${s.items.length} things`} (${has(where) ? 'nothing left to move' : 'where to is gone'})`, ok: false });
          break;
        }
        const target = el(where);
        const what = items.length === 1 ? name(items[0]) : `${items.length} things`;
        const into = !!s.into && target.kind === 'frame';
        if (!into && target.parentId && el(target.parentId)?.kind === 'collection') {
          steps.push({ text: `Move ${what} beside ${name(where)} (it’s inside a collection)`, ok: false });
          break;
        }
        if (into && items.every((id) => el(id).parentId === where)) {
          steps.push({ text: `Move ${what} into ${name(where)} (already there)`, ok: false });
          break;
        }
        steps.push({ text: into ? `Move ${what} into the frame ${name(where)}` : `Move ${what} beside ${name(where)}`, ok: true });
        const box = elementBounds(d, target);
        // A column: inside the frame from its top-left, or to the right of what they go beside.
        let y = into ? box.y + FRAME_PAD : box.y;
        const x = into ? box.x + FRAME_PAD : box.x + box.w + NOTE_GAP;
        const container = into ? where : (target.parentId ?? null);
        for (const id of items) {
          const b = elementBounds(d, el(id));
          add(moveOps(d, [id], x - b.x, y - b.y));
          y += b.h + GRID_GAP;
        }
        add([{ op: 'patch', elements: items.map((id) => ({ id, set: { parentId: container } })) }]);
        add(clearOf(d, items, container));
        if (into) {
          // The frame grows to hold what it was given.
          const kids = d.elements.filter((e) => e.parentId === where && e.kind !== 'comment').map((e) => elementBounds(d, e));
          const all = unionBox([{ x: box.x, y: box.y, w: box.w, h: box.h }, ...kids.map((k) => ({ x: k.x - FRAME_PAD, y: k.y - FRAME_PAD, w: k.w + FRAME_PAD * 2, h: k.h + FRAME_PAD * 2 }))]);
          if (all.x !== box.x || all.y !== box.y || all.w !== box.w || all.h !== box.h) add([{ op: 'patch', elements: [{ id: where, set: { x: all.x, y: all.y, w: all.w, h: all.h } }] }]);
        }
        break;
      }
      case 'remove': {
        const items = outermost(d, (s.items ?? []).filter(has));
        const ties = (s.ties ?? []).flatMap((t) => d.links.filter((l) => (l.from === t.from && l.to === t.to) || (l.from === t.to && l.to === t.from)).map((l) => l.id));
        if (!items.length && !ties.length) {
          steps.push({ text: 'Remove something (already gone)', ok: false });
          break;
        }
        const going = withDescendants(d, items);
        const inside = going.size - items.length;
        const names = items.map(name).join(', ');
        const words = [items.length ? `Remove ${names}${inside ? ` (with ${inside === 1 ? '1 thing' : `${inside} things`} inside)` : ''}` : '', ties.length ? `${items.length ? 'undo' : 'Undo'} ${ties.length === 1 ? '1 tie' : `${ties.length} ties`}` : '']
          .filter(Boolean)
          .join(', and ');
        const left = d.elements.filter((e) => e.kind !== 'comment' && !going.has(e.id)).length;
        if (removed + going.size + ties.length > REMOVE_MOST) {
          steps.push({ text: `${words} (more than ${REMOVE_MOST} things at once)`, ok: false });
          break;
        }
        if (items.length && left === 0) {
          steps.push({ text: `${words} (that would clear the board)`, ok: false });
          break;
        }
        removed += going.size + ties.length;
        steps.push({ text: words, ok: true });
        add(removeOps(d, items, ties));
        break;
      }
      case 'recolour': {
        const value = COLOURS.get(s.colour);
        const items = s.items.filter(has).filter((id) => ['text', 'shape'].includes(el(id).kind) && el(id).style?.fill !== value);
        if (!value || !items.length) {
          steps.push({ text: `Colour ${s.items.length === 1 ? 'something' : `${s.items.length} things`} ${s.colour} (nothing to change)`, ok: false });
          break;
        }
        steps.push({ text: `Colour ${items.length === 1 ? name(items[0]) : `${items.length} things`} ${s.colour}`, ok: true });
        add([{ op: 'patch', elements: items.map((id) => ({ id, set: { style: { ...el(id).style, fill: value } } })) }]);
        break;
      }
      case 'note': {
        const near = has(s.near) ? elementBounds(d, el(s.near)) : null;
        const h = noteHeight(s.text);
        const at = near ? { x: near.x + near.w + NOTE_GAP, y: near.y } : { x: inView.x - NOTE_W / 2, y: inView.y - h / 2 };
        const note = makeElement(d, { kind: 'text', x: at.x, y: at.y, w: NOTE_W, h, text: s.text, style: { fontSize: 15 } }, 'agent');
        add([{ op: 'put', elements: [note] }]);
        add(clearOf(d, [note.id], null));
        const ties = (s.tieTo ?? []).filter(has);
        if (ties.length) add([{ op: 'put', links: ties.map((t) => tieLink(note.id, t)) }]);
        const noted = s.text.length > 60 ? `${s.text.slice(0, 59)}…` : s.text;
        steps.push({
          text: `Add a note, “${noted}”${near ? `, beside ${name(s.near!)}` : ''}${ties.length > 1 ? `, tied to ${ties.length} things` : ties.length && ties[0] !== s.near ? `, tied to ${name(ties[0])}` : ties.length ? ', tied to it' : ''}`,
          ok: true,
        });
        break;
      }
      case 'tie': {
        if (!has(s.from) || !has(s.to)) {
          steps.push({ text: 'Tie two things (one is gone)', ok: false });
          break;
        }
        const words = `Tie ${name(s.from)} to ${name(s.to)}${s.label ? `: “${s.label}”` : ''}`;
        if (d.links.some((l) => (l.from === s.from && l.to === s.to) || (l.from === s.to && l.to === s.from))) {
          steps.push({ text: `${words} (already tied)`, ok: false });
          break;
        }
        add([{ op: 'put', links: [tieLink(s.from, s.to, { label: s.label, arrow: s.arrow ?? 'none' })] }]);
        steps.push({ text: words, ok: true });
        break;
      }
      case 'frame': {
        const items = movable(s.items);
        const box = selectionBox(d, items);
        if (!items.length || !box) {
          steps.push({ text: `Frame “${s.name}” (nothing left to put in it)`, ok: false });
          break;
        }
        // A grid, in their order on the board (top to bottom, left to right), as wide as it is tall or a little wider.
        const boxes = new Map(items.map((id) => [id, elementBounds(d, el(id))]));
        const sorted = [...items].sort((a, b) => boxes.get(a)!.y - boxes.get(b)!.y || boxes.get(a)!.x - boxes.get(b)!.x);
        const cols = Math.ceil(Math.sqrt(sorted.length * 1.4));
        const cellW = Math.max(...[...boxes.values()].map((b) => b.w));
        const rowsH: number[] = [];
        sorted.forEach((id, i) => {
          const r = Math.floor(i / cols);
          rowsH[r] = Math.max(rowsH[r] ?? 0, boxes.get(id)!.h);
        });
        const origin = { x: box.x, y: box.y };
        const layout: BoardOp[] = [];
        sorted.forEach((id, i) => {
          const r = Math.floor(i / cols);
          const b = boxes.get(id)!;
          const x = origin.x + FRAME_PAD + (i % cols) * (cellW + GRID_GAP) + (cellW - b.w) / 2;
          const y = origin.y + FRAME_PAD + rowsH.slice(0, r).reduce((a, h) => a + h + GRID_GAP, 0);
          layout.push(...moveOps(d, [id], x - b.x, y - b.y));
        });
        const width = Math.min(cols, sorted.length) * (cellW + GRID_GAP) - GRID_GAP + FRAME_PAD * 2;
        const height = rowsH.reduce((a, h) => a + h + GRID_GAP, 0) - GRID_GAP + FRAME_PAD * 2;
        const frame = makeElement(d, { kind: 'frame', name: s.name, x: origin.x, y: origin.y, w: width, h: height }, 'agent');
        add([...layout, { op: 'put', elements: [frame] }, { op: 'patch', elements: sorted.map((id) => ({ id, set: { parentId: frame.id } })) }]);
        add(clearOf(d, [frame.id], null));
        steps.push({ text: `Frame ${sorted.length === 1 ? name(sorted[0]) : `${sorted.length} things`} as “${s.name}”`, ok: true });
        break;
      }
      case 'collect': {
        const items = movable(s.items).filter((id) => el(id).kind === 'media');
        const made = items.length > 1 ? collectOps(d, items, s.name) : null;
        if (!made) {
          steps.push({ text: `Collect media as “${s.name}” (not enough left)`, ok: false });
          break;
        }
        add(made.ops);
        steps.push({ text: `Collect ${items.length} pieces of media as “${s.name}”`, ok: true });
        break;
      }
      case 'label': {
        if (!has(s.item)) {
          steps.push({ text: `Label something “${s.label}” (it’s gone)`, ok: false });
          break;
        }
        const words = `Label ${name(s.item)} “${s.label}”`;
        if (el(s.item).label === s.label) {
          steps.push({ text: `${words} (it already is)`, ok: false });
          break;
        }
        add([{ op: 'patch', elements: [{ id: s.item, set: { label: s.label } }] }]);
        steps.push({ text: words, ok: true });
        break;
      }
      case 'tidy': {
        const items = s.items.filter(has);
        const tidied = items.length > 1 ? tidyOps(d, items) : [];
        if (!tidied.length) {
          steps.push({ text: `Tidy ${items.length} things (nothing to move)`, ok: false });
          break;
        }
        add(tidied);
        steps.push({ text: `Tidy ${items.length} things along their ties`, ok: true });
        break;
      }
    }
  }

  // What's new is the agent's (collections are made as the person's by collectOps).
  const before = new Set(doc.elements.map((e) => e.id));
  const linksBefore = new Set(doc.links.map((l) => l.id));
  const owned = ops.map(
    (op): BoardOp =>
      op.op === 'put'
        ? {
            ...op,
            elements: op.elements?.map((e): BoardElement => (before.has(e.id) ? e : { ...e, createdBy: 'agent' })),
            links: op.links?.map((l) => (linksBefore.has(l.id) ? l : { ...l, createdBy: 'agent' as const })),
          }
        : op,
  );
  const after = applyOps(doc, owned);

  // What changes, for the board to show.
  const marks = new Map<string, ProposalMark>();
  const was = new Map(doc.elements.map((e) => [e.id, e]));
  for (const e of after.elements) {
    const old = was.get(e.id);
    if (!old) marks.set(e.id, 'added');
    else if (old.x !== e.x || old.y !== e.y || old.w !== e.w || old.h !== e.h || old.parentId !== e.parentId) marks.set(e.id, 'moved');
    else if (old.label !== e.label || textOf(old) !== textOf(e) || old.style?.fill !== e.style?.fill) marks.set(e.id, 'changed');
  }
  // What would go stays on the board until it's accepted, marked: the outermost of each thing removed.
  const stays = new Set(after.elements.map((e) => e.id));
  const going = doc.elements.filter((e) => !stays.has(e.id));
  const goingIds = new Set(going.map((e) => e.id));
  for (const e of going) if (!e.parentId || !goingIds.has(e.parentId)) marks.set(e.id, 'removed');
  const linksAfter = new Set(after.links.map((l) => l.id));
  const goingLinks = doc.links.filter((l) => !linksAfter.has(l.id));
  const shown: BoardDoc = going.length || goingLinks.length ? { ...after, elements: [...after.elements, ...going], links: [...after.links, ...goingLinks] } : after;
  // Only the outermost thing is marked: what moves inside something marked (or into something new) goes with it.
  const parentOf = new Map(after.elements.map((e) => [e.id, e.parentId]));
  for (const [id, m] of [...marks]) {
    const p = parentOf.get(id);
    if (m === 'moved' && p && marks.has(p)) marks.delete(id);
  }
  const links = new Set([...after.links.filter((l) => !linksBefore.has(l.id)), ...goingLinks].map((l) => l.id));
  return { ops: owned, after, shown, marks, links, steps };
}

/** The words on a thing that a proposal can change. */
const textOf = (e: BoardElement) => (e.kind === 'text' ? e.text : e.kind === 'frame' || e.kind === 'collection' ? e.name : undefined);

/** Where the board's things are, for the stand-in to place what it adds. */
export const boardBox = (doc: BoardDoc): Box | null =>
  selectionBox(
    doc,
    doc.elements.filter((e) => !e.parentId && e.kind !== 'comment').map((e) => e.id),
  );

// ——— A stand-in, until the agent is built: a few requests it understands ———

const sourceName = (s: string) => (s === 'web' ? 'Web' : (PLATFORM_NAMES[s as PlatformId] ?? s));
const STOP = new Set('a an and the to of with on in into for from by this that these those it them all my our'.split(' '));
const words = (s: string) =>
  s
    .toLowerCase()
    .match(/[\p{L}\p{N}']+/gu)
    ?.filter((w) => w.length > 2 && !STOP.has(w)) ?? [];
/** A name the request gives: "called X", "named X", "as X", or in quotes. */
const named = (request: string) => request.match(/["“']([^"”']{1,60})["”']/)?.[1] ?? request.match(/\b(?:called|named|titled)\s+(.{1,60}?)\s*$/i)?.[1];

/**
 * Proposes from the reading with a few rules: group/sort by source, frame
 * or collect what's selected, tie two things the request names, add a
 * note, label something, tidy. Anything else, it says it can't.
 */
export function proposeByRules(request: string, reading: BoardReading): unknown {
  const r = request.trim();
  const focus = reading.focus;
  const top = reading.items.filter((i) => !i.in && i.kind !== 'frame');
  const media = (refs: readonly string[]) => refs.filter((ref) => reading.items.find((i) => i.ref === ref)?.kind === 'media');

  if (/\b(group|sort|organi[sz]e|split|arrange)\b.*\b(source|platform|where)/i.test(r)) {
    const by = new Map<string, string[]>();
    for (const i of top) if (i.kind === 'media' && i.source && (!focus.length || focus.includes(i.ref))) by.set(i.source, [...(by.get(i.source) ?? []), i.ref]);
    const steps = [...by].map(([s, items]) => ({ do: 'frame', name: sourceName(s), items }));
    return { summary: `Frame the media by where it’s from: ${steps.map((s) => s.name).join(', ')}.`, steps };
  }
  if (/\b(collect|stack)\b/i.test(r)) {
    const items = media(focus.length ? focus : top.map((i) => i.ref));
    const name = named(r) ?? 'Collected';
    return { summary: `Collect ${items.length} pieces of media as “${name}”.`, steps: [{ do: 'collect', name, items }] };
  }
  if (/\b(frame|group|put)\b/i.test(r) && focus.length) {
    const name = named(r) ?? 'Grouped';
    return { summary: `Put what you picked in a frame called “${name}”.`, steps: [{ do: 'frame', name, items: focus }] };
  }
  if (/\b(remove|delete)\b/i.test(r) && focus.length) {
    return { summary: `Remove what you picked (${focus.length}).`, steps: [{ do: 'remove', items: focus }] };
  }
  if (/\brename\b/i.test(r) && focus.length === 1) {
    const name = named(r) ?? r.replace(/^.*\bto\b\s*/i, '').slice(0, 60);
    return { summary: `Rename what you picked to “${name}”.`, steps: [{ do: 'rename', item: focus[0], name }] };
  }
  if (/\b(tidy|clean up|neaten|lay out)\b/i.test(r)) {
    const items = focus.length ? focus : [...new Set(reading.groups.flat())];
    return { summary: 'Tidy what’s tied together.', steps: [{ do: 'tidy', items }] };
  }
  if (/\b(label|name|call)\b/i.test(r) && focus.length === 1) {
    const label = named(r) ?? r.replace(/^.*\b(?:label|name|call)\b\s*(?:it|this)?\s*(?:as)?\s*/i, '').slice(0, 60);
    return { summary: `Label what you picked “${label}”.`, steps: [{ do: 'label', item: focus[0], label }] };
  }
  if (/\b(note|write|jot)\b/i.test(r)) {
    const t = named(r) ?? r.replace(/^.*?\b(?:note|write|jot)\b\s*(?:down)?\s*(?:that|saying|:)?\s*/i, '');
    const text = t.charAt(0).toUpperCase() + t.slice(1);
    return { summary: 'Add a note.', steps: [{ do: 'note', text, near: focus[0], tieTo: focus.slice(0, 6) }] };
  }
  if (/\b(tie|link|connect)\b/i.test(r)) {
    // "tie X to Y": the best match for each side, by words.
    const [, a = '', b = ''] = r.match(/\b(?:tie|link|connect)\b(.*?)\b(?:to|with|and)\b(.*)$/i) ?? [];
    const best = (side: string, not?: string) => {
      const q = new Set(words(side));
      const scored = reading.items
        .filter((i) => i.ref !== not)
        .map((i) => ({ i, n: words([i.title, i.text, i.name, i.label, i.source].filter(Boolean).join(' ')).filter((w) => q.has(w)).length }))
        .filter((x) => x.n > 0)
        .sort((x, y) => y.n - x.n);
      return scored[0]?.i.ref;
    };
    const from = focus.length === 2 && !a.trim() ? focus[0] : best(a);
    const to = focus.length === 2 && !b.trim() ? focus[1] : best(b, from);
    if (from && to) return { summary: 'Tie two things together.', steps: [{ do: 'tie', from, to }] };
  }
  throw new Error('The stand-in agent couldn’t turn that into changes. Try “group by source”, “frame these called …”, “collect these”, “add a note …”, “tie … to …”, “rename this to …”, “remove these” or “tidy”.');
}

export function createMockChanger({ ms = 1100 }: { ms?: number } = {}): BoardChanger {
  return (request, reading) =>
    new Promise((resolve, reject) =>
      window.setTimeout(() => {
        try {
          resolve(toProposalForm(proposeByRules(request, reading), reading));
        } catch (e) {
          reject(e instanceof Error ? e : new Error(String(e)));
        }
      }, ms),
    );
}
