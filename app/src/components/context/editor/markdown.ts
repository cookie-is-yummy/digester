import { defaultMarkdownParser, defaultMarkdownSerializer, MarkdownSerializer, schema as markdownSchema } from 'prosemirror-markdown';
import { Fragment, Node as PMNode, Schema, type MarkType, type NodeType } from 'prosemirror-model';
import { InputRule, textblockTypeInputRule, wrappingInputRule } from 'prosemirror-inputrules';

/*
 * Markdown for the context's editors (ContextLineEditor, MarkdownEditor):
 * a schema for a section's lines (each line one block, with its id), the
 * Markdown schema for User input, converting to and from Markdown text,
 * and the input rules that make typing Markdown format in place ("live
 * preview"): `**bold**` turns bold as the second `**` is typed, `- ` starts
 * a list, and so on.
 */

/** A section's lines: the document is lines, each a block of inline Markdown, carrying the id of the line it shows. */
export const lineSchema = new Schema({
  nodes: {
    doc: { content: 'line+' },
    line: {
      content: 'text*',
      marks: '_',
      attrs: { id: { default: null } },
      parseDOM: [{ tag: 'li' }, { tag: 'p' }],
      toDOM: () => ['li', { class: 'sd-ctx-line' }, ['span', { class: 'sd-ctx-line__text' }, 0]],
    },
    text: {},
  },
  marks: markdownSchema.spec.marks,
});

/** One line's inline Markdown, as editor content. */
export function lineContent(text: string): Fragment {
  const doc = defaultMarkdownParser.parse(text);
  // Whatever block Markdown made of it (a heading for "# x", a list for "- x"), its inline content.
  let inline: PMNode | null = null;
  doc.descendants((node) => {
    if (inline || !node.isTextblock) return !inline;
    inline = node;
    return false;
  });
  if (!inline) return Fragment.empty;
  return Fragment.fromJSON(lineSchema, (inline as PMNode).content.toJSON() as object[]);
}

/** A line's editor content, as inline Markdown (one line, trimmed). */
export function lineMarkdown(line: PMNode): string {
  if (line.content.size === 0) return '';
  const paragraph = markdownSchema.node('paragraph', null, Fragment.fromJSON(markdownSchema, line.content.toJSON() as object[]));
  return defaultMarkdownSerializer.serialize(markdownSchema.node('doc', null, [paragraph])).replace(/\s+/g, ' ').trim();
}

/** A line's text as the editor would write it back: so text that only differs in escaping isn't taken for an edit. */
export const normalizeLine = (text: string) => lineMarkdown(lineSchema.node('line', null, lineContent(text)));

export const userInputSchema = markdownSchema;
export const parseMarkdown = (markdown: string): PMNode => defaultMarkdownParser.parse(markdown);
/** As the default, but bullets are written `- ` (as people type them). */
const userInputSerializer = new MarkdownSerializer(
  {
    ...defaultMarkdownSerializer.nodes,
    bullet_list: (state, node) => state.renderList(node, '  ', () => '- '),
  },
  defaultMarkdownSerializer.marks,
);

export const serializeMarkdown = (doc: PMNode): string => userInputSerializer.serialize(doc).replace(/\s+$/, '');
/** Markdown as the editor would write it back. */
export const normalizeMarkdown = (markdown: string) => serializeMarkdown(parseMarkdown(markdown));

/**
 * Text between two markers becomes marked as the closing one is typed:
 * `**bold**`, `*em*`, `` `code` ``. The markers go; the text stays, formatted.
 */
function markRule(pattern: RegExp, type: MarkType): InputRule {
  return new InputRule(pattern, (state, match, start, end) => {
    const [whole, lead, inner] = match;
    if (!inner || !inner.trim()) return null;
    const from = start + lead.length;
    const tr = state.tr.delete(from, end).insertText(inner, from);
    tr.addMark(from, from + inner.length, type.create());
    tr.removeStoredMark(type);
    void whole;
    return tr;
  });
}

/** `[text](url)`: a link, as the closing bracket is typed. */
function linkRule(type: MarkType): InputRule {
  return new InputRule(/(^|[^!])\[([^\]]+)\]\(([^)\s]+)\)$/, (state, match, start, end) => {
    const [, lead, label, href] = match;
    if (!/^(https?:|mailto:)/i.test(href)) return null;
    const from = start + lead.length;
    const tr = state.tr.delete(from, end).insertText(label, from);
    tr.addMark(from, from + label.length, type.create({ href }));
    tr.removeStoredMark(type);
    return tr;
  });
}

/** Rules for inline Markdown (both editors). */
export function inlineRules(marks: { strong: MarkType; em: MarkType; code: MarkType; link: MarkType }): InputRule[] {
  return [
    markRule(/(^|[^*])\*\*([^*]+)\*\*$/, marks.strong),
    markRule(/(^|[^_])__([^_]+)__$/, marks.strong),
    markRule(/(^|[^*])\*([^*\s][^*]*)\*$/, marks.em),
    markRule(/(^|[^_\w])_([^_\s][^_]*)_$/, marks.em),
    markRule(/(^|[^`])`([^`]+)`$/, marks.code),
    linkRule(marks.link),
  ];
}

/** Rules for block Markdown (User input): `# ` headings, `- ` and `1. ` lists, `> ` quotes, ``` code. */
export function blockRules(nodes: { heading: NodeType; bullet_list: NodeType; ordered_list: NodeType; blockquote: NodeType; code_block: NodeType }): InputRule[] {
  return [
    textblockTypeInputRule(/^(#{1,3})\s$/, nodes.heading, (match) => ({ level: match[1].length })),
    wrappingInputRule(/^\s*([-+*])\s$/, nodes.bullet_list, { tight: true }),
    wrappingInputRule(/^(\d+)\.\s$/, nodes.ordered_list, (match) => ({ order: +match[1], tight: true }), (match, node) => node.childCount + (node.attrs.order as number) === +match[1]),
    wrappingInputRule(/^\s*>\s$/, nodes.blockquote),
    textblockTypeInputRule(/^```$/, nodes.code_block),
  ];
}
