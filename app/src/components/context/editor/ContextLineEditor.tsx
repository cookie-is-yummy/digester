import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { baseKeymap, splitBlock, toggleMark } from 'prosemirror-commands';
import { history, redo, undo } from 'prosemirror-history';
import { inputRules } from 'prosemirror-inputrules';
import { keymap } from 'prosemirror-keymap';
import { Fragment, type Node as PMNode } from 'prosemirror-model';
import { EditorState, Plugin, PluginKey, TextSelection, type Transaction } from 'prosemirror-state';
import { Decoration, DecorationSet, EditorView, type NodeView, type ViewMutationRecord } from 'prosemirror-view';
import type { ContextLine, LineSectionKey } from '../../../context/types';
import { diffLines, type EditorLine, type LineDiff } from './lineDiff';
import { inlineRules, lineContent, lineMarkdown, lineSchema, normalizeLine } from './markdown';
import './editor.css';

/** What's shown at the end of a line, from outside the editor. */
export type LineMeta = {
  /** Written by the AI and not confirmed: "Inferred". */
  inferred?: boolean;
  /** The AI added or changed it since the person last looked. */
  update?: boolean;
  /** The project it's about, where lines of several projects show together. */
  project?: string;
  /** Kept until a day ("Dec 10"): said quietly after it. */
  until?: string;
  /** Hovering the line: where it came from ("From 2 chats"). */
  title?: string;
};

/** What a section's header can ask of its editor. */
export type ContextLineEditorHandle = {
  /** A new, empty line at the end (or the empty one there), with the caret in it. */
  addLine: () => void;
};

export type ContextLineEditorProps = {
  ref?: Ref<ContextLineEditorHandle>;
  section: LineSectionKey;
  /** The lines to show, in order. */
  lines: readonly ContextLine[];
  /** New lines are about this project (null: general). */
  projectId: string | null;
  placeholder: string;
  label: string;
  meta: (line: ContextLine) => LineMeta;
  /** The person's changes, when they pause or leave the editor. */
  onSave: (diff: LineDiff) => void;
  /** A line's "…" (or Alt+Enter in it). */
  onMore: (lineId: string, anchor: HTMLElement) => void;
};

/** How long typing must pause before what's changed is kept. */
const SAVE_AFTER_MS = 1000;

const SYNC = 'sd-sync';
const decoKey = new PluginKey<DecorationSet>('sd-line-decorations');

const docFor = (lines: readonly ContextLine[]): PMNode =>
  lineSchema.node(
    'doc',
    null,
    lines.length ? lines.map((l) => lineSchema.node('line', { id: l.id }, lineContent(l.text))) : [lineSchema.node('line', { id: null })],
  );

const editorLines = (doc: PMNode): EditorLine[] => {
  const out: EditorLine[] = [];
  doc.forEach((n) => out.push({ id: (n.attrs.id as string | null) ?? null, text: lineMarkdown(n) }));
  return out;
};

/** Whether the editor shows exactly these lines (ids, order, text). */
const shows = (doc: PMNode, lines: readonly ContextLine[]) => {
  const now = editorLines(doc).filter((l) => l.text);
  return now.length === lines.length && now.every((l, i) => l.id === lines[i].id && l.text === normalizeLine(lines[i].text));
};

/** What a line's end shows, carried on its node decoration. */
type LineEnd = { id: string; meta: LineMeta };

const MORE_GLYPH =
  '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><circle cx="3" cy="7" r="1.2" fill="currentColor"/><circle cx="7" cy="7" r="1.2" fill="currentColor"/><circle cx="11" cy="7" r="1.2" fill="currentColor"/></svg>';

/**
 * A line's row: its text (what's edited), and beside it, outside the text,
 * its labels and "…". Kept apart so the caret, End and selection only ever
 * see the text.
 */
class LineView implements NodeView {
  dom: HTMLLIElement;
  contentDOM: HTMLSpanElement;
  private end: HTMLSpanElement;
  private shown = '';

  constructor(
    private node: PMNode,
    decorations: readonly Decoration[],
    private onMore: (id: string, button: HTMLElement) => void,
  ) {
    this.dom = document.createElement('li');
    this.dom.className = 'sd-ctx-line';
    this.contentDOM = document.createElement('span');
    this.contentDOM.className = 'sd-ctx-line__text';
    this.end = document.createElement('span');
    this.end.className = 'sd-ctx-line__end';
    this.end.contentEditable = 'false';
    this.dom.append(this.contentDOM, this.end);
    this.render(decorations);
  }

  update(node: PMNode, decorations: readonly Decoration[]) {
    if (node.type !== this.node.type) return false;
    this.node = node;
    this.render(decorations);
    return true;
  }

  private render(decorations: readonly Decoration[]) {
    const end = decorations.map((d) => (d.spec as { end?: LineEnd }).end).find(Boolean);
    const m = end?.meta;
    const key = end ? `${end.id}|${m?.inferred ? 'i' : ''}|${m?.update ? 'u' : ''}|${m?.project ?? ''}|${m?.until ?? ''}` : '';
    if (key === this.shown) return;
    this.shown = key;
    this.end.replaceChildren();
    if (!end || !m) return;
    if (m.update) {
      const dot = document.createElement('span');
      dot.className = 'sd-ctx-line__new';
      dot.setAttribute('aria-label', 'New');
      this.end.append(dot);
    }
    if (m.until) {
      const until = document.createElement('span');
      until.className = 'sd-ctx-line__until';
      until.textContent = `until ${m.until}`;
      this.end.append(until);
    }
    for (const [text, cls] of [
      [m.project, 'sd-ctx-line__tag'],
      [m.inferred ? 'Inferred' : undefined, 'sd-ctx-line__tag sd-ctx-line__tag--inferred'],
    ] as const) {
      if (!text) continue;
      const tag = document.createElement('span');
      tag.className = cls;
      tag.textContent = text;
      this.end.append(tag);
    }
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'sd-ctx-line__more';
    more.tabIndex = -1;
    more.dataset.lineMore = end.id;
    more.setAttribute('aria-label', 'More for this line');
    more.innerHTML = MORE_GLYPH;
    more.addEventListener('mousedown', (e) => e.preventDefault());
    more.addEventListener('click', (e) => {
      e.preventDefault();
      this.onMore(end.id, more);
    });
    this.end.append(more);
  }

  stopEvent(e: Event) {
    return this.end.contains(e.target as Node);
  }

  ignoreMutation(m: ViewMutationRecord) {
    return m.type !== 'selection' && this.end.contains(m.target);
  }
}

/**
 * A section's lines, edited as Markdown that formats as it's typed: one
 * line per row (Enter starts the next), `**bold**`, `*italics*`, `` `code` ``
 * and `[links](https://…)` take effect as they're closed, and ⌘B, ⌘I and ⌘E
 * do the same. Each row knows its line, so what changed is exact
 * (lineDiff.ts): kept when typing pauses, or when the editor loses focus.
 * Lines added elsewhere (a chat, another device) come in when nothing's
 * waiting to be kept. ⌘Z undoes within the editor.
 */
export function ContextLineEditor({ ref, section, lines, projectId, placeholder, label, meta, onSave, onMore }: ContextLineEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  // What the editor was last in step with: changes are worked out against it.
  const base = useRef<readonly ContextLine[]>(lines);
  const latest = useRef(lines);
  latest.current = lines;
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const props = useRef({ meta, onSave, onMore, section, projectId, placeholder });
  props.current = { meta, onSave, onMore, section, projectId, placeholder };

  useEffect(() => {
    const save = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      const v = view.current;
      if (!v || !dirty.current) return;
      dirty.current = false;
      const diff = diffLines(editorLines(v.state.doc), base.current, { section: props.current.section, projectId: props.current.projectId });
      // A line the store no longer has (removed by a chat meanwhile): an edit to it is kept as a new line; a move is dropped.
      const there = new Set(latest.current.map((l) => l.id));
      diff.changes = diff.changes.flatMap((c) => {
        if (c.type === 'line.move' && !there.has(c.id)) return [];
        if (c.type === 'line.edit' && !there.has(c.id)) {
          const was = base.current.find((l) => l.id === c.id);
          return [{ type: 'line.add' as const, line: { id: c.newId, section: props.current.section, text: c.text, position: was?.position ?? 'a0', projectId: props.current.projectId } }];
        }
        return [c];
      });
      if (diff.changes.length) props.current.onSave(diff);
      // The editor's rows take the ids just made; rows left empty forget theirs.
      const tr = v.state.tr.setMeta(SYNC, true).setMeta('addToHistory', false);
      let i = 0;
      v.state.doc.forEach((node, offset) => {
        const id = diff.ids.get(i) ?? (lineMarkdown(node) ? node.attrs.id : null);
        if (id !== node.attrs.id) tr.setNodeMarkup(offset, undefined, { id });
        i += 1;
      });
      if (tr.docChanged) v.dispatch(tr);
      base.current = latest.current;
    };

    const decorations = new Plugin<DecorationSet>({
      key: decoKey,
      state: {
        init: (_, state) => decorate(state.doc),
        apply: (tr, set) => (tr.docChanged || tr.getMeta(decoKey) ? decorate(tr.doc) : set),
      },
      props: {
        decorations: (state) => decoKey.getState(state),
        nodeViews: { line: (node, _view, _pos, decorations) => new LineView(node, decorations, more) },
      },
    });

    function decorate(doc: PMNode): DecorationSet {
      const { meta: metaOf, placeholder: hint } = props.current;
      const byId = new Map(latest.current.map((l) => [l.id, l]));
      const decos: Decoration[] = [];
      if (doc.childCount === 1 && doc.firstChild!.content.size === 0) decos.push(Decoration.node(0, doc.firstChild!.nodeSize, { class: 'is-empty', 'data-placeholder': hint }));
      doc.forEach((node, offset) => {
        const line = node.attrs.id ? byId.get(node.attrs.id as string) : undefined;
        if (!line) return;
        const m = metaOf(line);
        const end: LineEnd = { id: line.id, meta: m };
        decos.push(Decoration.node(offset, offset + node.nodeSize, { 'data-author': line.author, ...(m.update ? { 'data-update': '' } : {}), ...(m.title ? { title: m.title } : {}) }, { end }));
      });
      return DecorationSet.create(doc, decos);
    }

    const more = (id: string, button: HTMLElement) => {
      save();
      props.current.onMore(id, button);
    };

    // An id copied by splitting a line (or pasting) stays with the first copy.
    const uniqueIds = new Plugin({
      appendTransaction: (trs, _, state) => {
        if (!trs.some((t) => t.docChanged)) return null;
        const seen = new Set<string>();
        const tr = state.tr;
        state.doc.forEach((node, offset) => {
          const id = node.attrs.id as string | null;
          if (!id) return;
          if (seen.has(id)) tr.setNodeMarkup(offset, undefined, { id: null });
          else seen.add(id);
        });
        return tr.docChanged ? tr.setMeta('addToHistory', true) : null;
      },
    });

    // Rows left empty (a "+" not typed into, a line cleared) go when the editor is left; one stays, to show the placeholder.
    const dropEmptyRows = () => {
      const v = view.current;
      if (!v || v.state.doc.childCount < 2) return;
      const tr = v.state.tr.setMeta(SYNC, true).setMeta('addToHistory', false);
      const empty: [number, number][] = [];
      v.state.doc.forEach((node, offset) => {
        if (node.content.size === 0) empty.push([offset, offset + node.nodeSize]);
      });
      if (empty.length === v.state.doc.childCount) empty.shift();
      for (const [from, to] of empty.reverse()) tr.delete(from, to);
      if (tr.docChanged) v.dispatch(tr);
    };

    const moreForCaret = (state: EditorState) => {
      const id = state.selection.$from.node(1)?.attrs.id as string | null | undefined;
      if (!id) return false;
      const button = host.current?.querySelector<HTMLElement>(`[data-line-more="${CSS.escape(id)}"]`);
      if (!button) return false;
      more(id, button);
      return true;
    };

    const marks = lineSchema.marks;
    const state = EditorState.create({
      doc: docFor(lines),
      plugins: [
        inputRules({ rules: inlineRules({ strong: marks.strong, em: marks.em, code: marks.code, link: marks.link }) }),
        keymap({
          'Mod-z': undo,
          'Mod-Shift-z': redo,
          'Mod-y': redo,
          'Mod-b': toggleMark(marks.strong),
          'Mod-i': toggleMark(marks.em),
          'Mod-e': toggleMark(marks.code),
          Enter: splitBlock,
          'Shift-Enter': splitBlock,
          'Alt-Enter': (s) => moreForCaret(s),
        }),
        keymap(baseKeymap),
        history(),
        uniqueIds,
        decorations,
      ],
    });

    const v = new EditorView(host.current!, {
      state,
      attributes: { class: 'sd-ctx-editor sd-ctx-editor--lines', role: 'textbox', 'aria-multiline': 'true', 'aria-label': label, spellcheck: 'true' },
      dispatchTransaction(tr: Transaction) {
        const next = v.state.apply(tr);
        v.updateState(next);
        if (tr.docChanged && !tr.getMeta(SYNC)) {
          dirty.current = true;
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(save, SAVE_AFTER_MS);
        }
      },
      handleDOMEvents: {
        blur: () => {
          save();
          dropEmptyRows();
          return false;
        },
      },
    });
    view.current = v;
    return () => {
      save();
      v.destroy();
      view.current = null;
    };
    // The editor is made once; what changes reaches it through the refs and the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      addLine: () => {
        const v = view.current;
        if (!v) return;
        const { doc } = v.state;
        const last = doc.lastChild!;
        let tr = v.state.tr;
        let at: number;
        if (last.content.size === 0) at = doc.content.size - 1;
        else {
          tr = tr.insert(doc.content.size, lineSchema.node('line', { id: null }));
          at = doc.content.size + 1;
        }
        v.dispatch(tr.setSelection(TextSelection.create(tr.doc, at)).scrollIntoView());
        v.focus();
      },
    }),
    [],
  );

  // Lines changed elsewhere (or a save came back): shown, unless the person has changes waiting.
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    if (dirty.current) {
      v.dispatch(v.state.tr.setMeta(decoKey, true).setMeta(SYNC, true));
      return;
    }
    base.current = lines;
    if (shows(v.state.doc, lines)) {
      v.dispatch(v.state.tr.setMeta(decoKey, true).setMeta(SYNC, true));
      return;
    }
    // Keep the caret on the same line, at the same place in it.
    const { $from } = v.state.selection;
    const caretLine = $from.depth >= 1 ? ($from.node(1).attrs.id as string | null) : null;
    const caretOffset = $from.parentOffset;
    const doc = docFor(lines);
    const tr = v.state.tr.replaceWith(0, v.state.doc.content.size, Fragment.from(doc.content)).setMeta(SYNC, true).setMeta('addToHistory', false).setMeta(decoKey, true);
    if (v.hasFocus() && caretLine) {
      let target: number | null = null;
      tr.doc.forEach((node, offset) => {
        if (target === null && node.attrs.id === caretLine) target = offset + 1 + Math.min(caretOffset, node.content.size);
      });
      if (target !== null) tr.setSelection(TextSelection.create(tr.doc, target));
    }
    v.dispatch(tr);
  }, [lines, meta]);

  return <div ref={host} className="sd-ctx-editor-host" data-section={section} />;
}
