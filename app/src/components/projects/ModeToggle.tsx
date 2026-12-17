import { motion } from 'motion/react';
import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import './ModeToggle.css';

export type ModeChoice = { id: string; label: string; icon?: ReactNode };

export type ModeToggleProps = {
  /** Its accessible name: "What the prompt box starts". */
  label: string;
  choices: readonly ModeChoice[];
  value: string;
  onChange: (id: string) => void;
};

/** The chip's slide: one smooth move, no bounce. */
const SLIDE = { type: 'tween', duration: 0.32, ease: [0.32, 0.72, 0, 1] } as const;

/**
 * A small two-way switch in a prompt box, beside "+" (Chat · Scroll session): the
 * chosen one sits on a chip, which slides across when the choice changes; the
 * labels fade between their colours, and the other one fades in its colour
 * when pointed at. The arrow keys move between them, as in any radio group.
 */
export function ModeToggle({ label, choices, value, onChange }: ModeToggleProps) {
  const group = useRef<HTMLDivElement>(null);
  const chip = `sd-mode-chip-${useId()}`;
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
          {c.id === value && <motion.span layoutId={chip} className="sd-mode-toggle__chip" transition={SLIDE} aria-hidden="true" />}
          {c.icon && <span className="sd-mode-toggle__icon">{c.icon}</span>}
          <span className="sd-mode-toggle__label">{c.label}</span>
        </button>
      ))}
    </div>
  );
}
