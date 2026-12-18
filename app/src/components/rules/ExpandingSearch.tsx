import { useEffect, useRef, useState } from 'react';
import { HintButton } from '../tooltip/HintButton';
import { CloseGlyph, SearchToolGlyph } from './glyphs';
import './ExpandingSearch.css';

export type ExpandingSearchProps = {
  value: string;
  onChange: (value: string) => void;
  /** The button's tooltip and the field's name: "Search rules and tasks". */
  label: string;
  placeholder?: string;
  /** Where the button's tooltip shows: above (default), or below in a top bar. */
  hintPlacement?: 'above' | 'below';
};

/** How long the field takes to fold back into the button (ms; as in ExpandingSearch.css). */
const FOLD_MS = 200;

/**
 * A search button that opens into a field: it widens from the button into a
 * bar with the magnifier, the text and a clear button. The clear button
 * empties it, or closes it when it's empty; so do Escape, and leaving it
 * empty. It stays open while it holds a search.
 */
export function ExpandingSearch({ value, onChange, label, placeholder = `${label}…`, hintPlacement = 'above' }: ExpandingSearchProps) {
  const [phase, setPhase] = useState<'closed' | 'open' | 'closing'>(value ? 'open' : 'closed');
  const input = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  /** Closed from the keyboard: the button takes focus back. */
  const refocus = useRef(false);

  useEffect(() => {
    if (phase !== 'closing') return;
    const t = window.setTimeout(() => setPhase('closed'), FOLD_MS);
    return () => window.clearTimeout(t);
  }, [phase]);

  useEffect(() => {
    if (phase === 'closed' && refocus.current) {
      refocus.current = false;
      button.current?.focus();
    }
  }, [phase]);

  const close = (fromKeyboard: boolean) => {
    refocus.current = fromKeyboard;
    onChange('');
    setPhase('closing');
  };

  if (phase === 'closed') {
    return (
      <HintButton anchorRef={button} label={label} placement={hintPlacement} className="sd-btn sd-btn--ghost sd-btn--icon sd-rules-actions__tool" onClick={() => setPhase('open')}>
        <SearchToolGlyph />
      </HintButton>
    );
  }

  return (
    <div className="sd-search" role="search" data-closing={phase === 'closing' || undefined} onClick={() => input.current?.focus()}>
      <span className="sd-search__icon">
        <SearchToolGlyph />
      </span>
      <input
        ref={input}
        className="sd-search__input"
        type="search"
        autoFocus
        value={value}
        placeholder={placeholder}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          e.preventDefault();
          if (value) onChange('');
          else close(true);
        }}
        onBlur={(e) => {
          // Left empty (and not for its own clear button): folds away.
          if (!value && !e.currentTarget.parentElement?.contains(e.relatedTarget as Node | null)) close(false);
        }}
      />
      <button
        type="button"
        className="sd-search__clear"
        aria-label={value ? 'Clear search' : 'Close search'}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.stopPropagation();
          if (value) {
            onChange('');
            input.current?.focus();
          } else close(true);
        }}
      >
        <CloseGlyph />
      </button>
    </div>
  );
}
