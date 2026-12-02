import { useLayoutEffect, useRef } from 'react';
import { motion } from 'motion/react';
import type { FindKind, FindQuery } from '../../boards/find';
import { PlatformMark } from '../embed/platformMarks';
import { PLATFORM_NAMES, type PlatformId } from '../embed/platforms';
import { DialogCloseGlyph } from '../rules/glyphs';
import './BoardFind.css';

/*
 * Find on the board (⌘F): words to look for, and filters for what kind of
 * thing and, for media, where it's from. What isn't found fades back; what
 * is found is ringed, and Enter (Shift+Enter: back) moves the view to each
 * in turn. "Select" picks them all, to group, tie or collect them.
 */

export type BoardFindProps = {
  query: FindQuery;
  onChange: (q: FindQuery) => void;
  facets: {
    kinds: { kind: FindKind; name: string; count: number }[];
    sources: { id: string; count: number }[];
  };
  hits: number;
  /** Which hit the view is on (0-based), or -1 before stepping. */
  at: number;
  onStep: (by: 1 | -1) => void;
  onSelectAll: () => void;
  onClose: () => void;
  /** Bumped to put the cursor back in the box (⌘F again). */
  focusKey: number;
};

const toggle = <T,>(list: readonly T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

export function sourceName(id: string): string {
  return id === 'web' ? 'Web pages' : (PLATFORM_NAMES[id as PlatformId] ?? id);
}

export function BoardFind({ query, onChange, facets, hits, at, onStep, onSelectAll, onClose, focusKey }: BoardFindProps) {
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, [focusKey]);
  const active = !!query.text.trim() || query.kinds.length > 0 || query.sources.length > 0;

  return (
    <motion.section
      className="sd-board-find"
      data-board-control
      aria-label="Find on the board"
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="sd-board-find__row">
        <SearchGlyph />
        <input
          ref={input}
          className="sd-board-find__input"
          value={query.text}
          placeholder="Find on the board"
          aria-label="Find on the board"
          spellCheck={false}
          onChange={(e) => onChange({ ...query, text: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onStep(e.shiftKey ? -1 : 1);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              onClose();
            }
          }}
        />
        <span className="sd-board-find__count" aria-live="polite">
          {active ? (hits ? `${at >= 0 ? at + 1 : '–'} of ${hits}` : 'None') : ''}
        </span>
        <button type="button" className="sd-board-find__icon" aria-label="Previous (Shift+Enter)" title="Previous (Shift+Enter)" disabled={!hits} onClick={() => onStep(-1)}>
          <StepGlyph up />
        </button>
        <button type="button" className="sd-board-find__icon" aria-label="Next (Enter)" title="Next (Enter)" disabled={!hits} onClick={() => onStep(1)}>
          <StepGlyph />
        </button>
        <button type="button" className="sd-board-find__select" disabled={!hits || !active} onClick={onSelectAll}>
          Select
        </button>
        <button type="button" className="sd-board-find__icon" aria-label="Close (Esc)" title="Close (Esc)" onClick={onClose}>
          <DialogCloseGlyph />
        </button>
      </div>
      {(facets.kinds.length > 1 || facets.sources.length > 1) && (
        <div className="sd-board-find__filters" role="group" aria-label="Filters">
          {facets.kinds.map((k) => (
            <button
              key={k.kind}
              type="button"
              className="sd-board-find__chip"
              aria-pressed={query.kinds.includes(k.kind)}
              onClick={() => onChange({ ...query, kinds: toggle(query.kinds, k.kind) })}
            >
              {k.name}
              <span className="sd-board-find__chip-count">{k.count}</span>
            </button>
          ))}
          {facets.sources.length > 1 && <span className="sd-board-find__divider" aria-hidden="true" />}
          {facets.sources.length > 1 &&
            facets.sources.map((s) => (
              <button
                key={s.id}
                type="button"
                className="sd-board-find__chip"
                aria-pressed={query.sources.includes(s.id)}
                onClick={() => onChange({ ...query, sources: toggle(query.sources, s.id) })}
              >
                {s.id !== 'web' && <PlatformMark platform={s.id as PlatformId} size={12} />}
                {sourceName(s.id)}
                <span className="sd-board-find__chip-count">{s.count}</span>
              </button>
            ))}
        </div>
      )}
    </motion.section>
  );
}

function SearchGlyph() {
  return (
    <svg className="sd-board-find__glyph" width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10.4 10.4l3.2 3.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function StepGlyph({ up = false }: { up?: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d={up ? 'M3.5 8.5L7 5l3.5 3.5' : 'M3.5 5.5L7 9l3.5-3.5'} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
