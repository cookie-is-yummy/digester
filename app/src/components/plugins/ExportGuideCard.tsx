import { useId, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { ExportGuide } from '../../plugins/exportGuides';
import { ChevronDownGlyph, ExternalGlyph } from './glyphs';
import './ExportGuideCard.css';

export type ExportGuideCardProps = {
  guide: ExportGuide;
  /** Opens with its steps showing (nothing has been brought in yet). */
  open?: boolean;
};

const OPEN = { height: 'auto', opacity: 1 };
const SHUT = { height: 0, opacity: 0 };
const EASE = { duration: 0.22, ease: [0.3, 0, 0.2, 1] } as const;

/**
 * "How to get your file", as one of a source's connection cards: a link to
 * where the export is asked for, and the steps that make it a file this can
 * read. Open until something has been brought in; a chevron after that.
 */
export function ExportGuideCard({ guide, open: initial = false }: ExportGuideCardProps) {
  const [open, setOpen] = useState(initial);
  const id = useId();
  return (
    <li className="sd-plugin-step sd-export-guide" data-open={open || undefined}>
      <span className="sd-plugin-step__body">
        <button type="button" className="sd-export-guide__head" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
          <span className="sd-plugin-step__title">How to get your file</span>
          <ChevronDownGlyph />
        </button>
        <AnimatePresence initial={false}>
          {open && (
            <motion.span key="steps" id={id} className="sd-export-guide__clip" initial={SHUT} animate={OPEN} exit={SHUT} transition={EASE}>
              <ol className="sd-export-guide__steps">
                {guide.steps.map((s) => (
                  <li key={s.lead}>
                    <strong>{s.lead}</strong> {s.text}
                  </li>
                ))}
              </ol>
              <span className="sd-export-guide__note">{guide.note}</span>
              <a className="sd-rule-btn sd-export-guide__link" href={guide.link.url} target="_blank" rel="noopener noreferrer">
                {guide.link.label}
                <ExternalGlyph />
              </a>
            </motion.span>
          )}
        </AnimatePresence>
      </span>
    </li>
  );
}
