import { useEffect, useRef } from 'react';
import { baseKeymap, chainCommands, exitCode, toggleMark } from 'prosemirror-commands';
import { history, redo, undo } from 'prosemirror-history';
import { inputRules } from 'prosemirror-inputrules';
import { keymap } from 'prosemirror-keymap';
import { liftListItem, sinkListItem, splitListItem } from 'prosemirror-schema-list';
import { EditorState, Plugin, type Transaction } from 'prosemirror-state';
import { Decoration, DecorationSet, EditorView } from 'prosemirror-view';
import { blockRules, inlineRules, normalizeMarkdown, parseMarkdown, serializeMarkdown, userInputSchema } from './markdown';
import './editor.css';

export type MarkdownEditorProps = {
  value: string;
  placeholder: string;
  label: string;
  /** The Markdown, when typing pauses or the editor loses focus (only if it changed). */
  onSave: (markdown: string) => void;
};

const SAVE_AFTER_MS = 1000;
const SYNC = 'sd-sync';

/**
 * Free Markdown that formats as it's typed (User input): `# ` makes a
 * heading, `- ` or `1. ` a list, `> ` a quote, ``` a code block, and the
 * inline marks as in ContextLineEditor. Tab and Shift+Tab indent list items.
 * Kept as Markdown; what's typed elsewhere comes in when nothing's waiting.
 */
export function MarkdownEditor({ value, placeholder, label, onSave }: MarkdownEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const props = useRef({ onSave, placeholder });
  props.current = { onSave, placeholder };

  useEffect(() => {
    const save = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      const v = view.current;
      if (!v || !dirty.current) return;
      dirty.current = false;
      props.current.onSave(serializeMarkdown(v.state.doc));
    };

    const empty = new Plugin({
      props: {
        decorations: (state) => {
          const { doc } = state;
          const only = doc.childCount === 1 ? doc.firstChild : null;
          if (!only || !only.isTextblock || only.content.size > 0) return null;
          return DecorationSet.create(doc, [Decoration.node(0, only.nodeSize, { class: 'is-empty', 'data-placeholder': props.current.placeholder })]);
        },
      },
    });

    const s = userInputSchema;
    const n = s.nodes;
    const m = s.marks;
    const v = new EditorView(host.current!, {
      state: EditorState.create({
        doc: parseMarkdown(value),
        plugins: [
          inputRules({ rules: [...blockRules({ heading: n.heading, bullet_list: n.bullet_list, ordered_list: n.ordered_list, blockquote: n.blockquote, code_block: n.code_block }), ...inlineRules({ strong: m.strong, em: m.em, code: m.code, link: m.link })] }),
          keymap({
            'Mod-z': undo,
            'Mod-Shift-z': redo,
            'Mod-y': redo,
            'Mod-b': toggleMark(m.strong),
            'Mod-i': toggleMark(m.em),
            'Mod-e': toggleMark(m.code),
            Enter: splitListItem(n.list_item),
            'Shift-Enter': chainCommands(exitCode, (state, dispatch) => {
              dispatch?.(state.tr.replaceSelectionWith(n.hard_break.create()).scrollIntoView());
              return true;
            }),
            Tab: sinkListItem(n.list_item),
            'Shift-Tab': liftListItem(n.list_item),
          }),
          keymap(baseKeymap),
          history(),
          empty,
        ],
      }),
      attributes: { class: 'sd-ctx-editor sd-ctx-editor--free', role: 'textbox', 'aria-multiline': 'true', 'aria-label': label, spellcheck: 'true' },
      dispatchTransaction(tr: Transaction) {
        v.updateState(v.state.apply(tr));
        if (tr.docChanged && !tr.getMeta(SYNC)) {
          dirty.current = true;
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(save, SAVE_AFTER_MS);
        }
      },
      handleDOMEvents: {
        blur: () => {
          save();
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
    // Made once; new values come in below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const v = view.current;
    if (!v || dirty.current) return;
    if (normalizeMarkdown(value) === serializeMarkdown(v.state.doc)) return;
    const doc = parseMarkdown(value);
    v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, doc.content).setMeta(SYNC, true).setMeta('addToHistory', false));
  }, [value]);

  return <div ref={host} className="sd-ctx-editor-host" />;
}
