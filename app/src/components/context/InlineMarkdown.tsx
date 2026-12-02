import type { ReactNode } from 'react';
import { lineContent } from './editor/markdown';

const SAFE_LINK = /^(https?:|mailto:)/i;

/**
 * A line's inline Markdown (bold, italics, code, links), shown formatted
 * outside the editor: in History and in suggestions. Built as elements
 * from the editor's own parse, never as HTML; links open only http(s) and
 * mail addresses.
 */
export function InlineMarkdown({ text }: { text: string }) {
  const out: ReactNode[] = [];
  lineContent(text).forEach((node, _offset, index) => {
    let el: ReactNode = node.text ?? '';
    for (const mark of node.marks) {
      const name = mark.type.name;
      if (name === 'strong') el = <strong>{el}</strong>;
      else if (name === 'em') el = <em>{el}</em>;
      else if (name === 'code') el = <code>{el}</code>;
      else if (name === 'link' && SAFE_LINK.test(String(mark.attrs.href)))
        el = (
          <a href={String(mark.attrs.href)} target="_blank" rel="noreferrer noopener">
            {el}
          </a>
        );
    }
    out.push(<span key={index}>{el}</span>);
  });
  return <>{out}</>;
}
