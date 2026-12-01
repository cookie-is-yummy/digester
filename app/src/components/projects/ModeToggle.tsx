import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import './ModeToggle.css';

export type ModeChoice = { id: string; label: string; icon?: ReactNode };

export type ModeToggleProps = {
  /** Its accessible name: "What the prompt box starts". */
  label: string;
  choices: readonly ModeChoice[];
  value: string;
  onChange: (id: string) => void;
};

/**
 * A small two-way switch under a prompt box (Chat · Scroll session): the
 * chosen one sits on a chip, the other fades in its colour when pointed at.
 * The arrow keys move between them, as in any radio group.
 */
export function ModeToggle({ label, choices, value, onChange }: ModeToggleProps) {
  const group = useRef<HTMLDivElement>(null);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const k = (choices.findIndex((c) => c.id === value) + step + choices.length) % choices.length;
    onChange(choices[k].id);
    group.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[k]?.focus();
  };
  return (
    <div ref={group} className="sd-mode-toggle" role="radiogroup" aria-label={label} onKeyDown={onKeyDown}>
      {choices.map((c) => (
        <button
          key={c.id}
          type="button"
          role="radio"
          aria-checked={c.id === value}
          tabIndex={c.id === value ? 0 : -1}
          className="sd-mode-toggle__choice"
          onClick={() => onChange(c.id)}
        >
          {c.icon && <span className="sd-mode-toggle__icon">{c.icon}</span>}
          {c.label}
        </button>
      ))}
    </div>
  );
}
