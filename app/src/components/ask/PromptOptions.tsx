import type { ReactNode, Ref } from 'react';
import './PromptOptions.css';

export type PromptOptionsProps = {
  /** Left side: the project picker, and the Chat · Scroll session toggle where there is one. */
  start?: ReactNode;
  /** Right side: model and permission mode. */
  end?: ReactNode;
};

/** The row of settings under the prompt box, as drawn in ask.svg. */
export function PromptOptions({ start, end }: PromptOptionsProps) {
  return (
    <div className="sd-prompt-options">
      <div className="sd-prompt-options__start">{start}</div>
      <div className="sd-prompt-options__spacer" />
      <div className="sd-prompt-options__end">{end}</div>
    </div>
  );
}

export type OptionTriggerProps = {
  ref?: Ref<HTMLButtonElement>;
  open: boolean;
  onToggle: () => void;
  /** Accessible name, e.g. "Project: Work". */
  label: string;
  className?: string;
  children: ReactNode;
};

/**
 * A text button in that row that opens a menu. Plain text at rest, as drawn;
 * a soft background on hover and while its menu is open.
 */
export function OptionTrigger({ ref, open, onToggle, label, className, children }: OptionTriggerProps) {
  return (
    <button
      ref={ref}
      type="button"
      className={`sd-option-trigger${className ? ` ${className}` : ''}`}
      aria-haspopup="menu"
      aria-expanded={open}
      aria-label={label}
      data-open={open || undefined}
      onClick={onToggle}
      onKeyDown={(e) => {
        if (e.key === 'ArrowDown' && !open) {
          e.preventDefault();
          onToggle();
        }
      }}
    >
      {children}
    </button>
  );
}
