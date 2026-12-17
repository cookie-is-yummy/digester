import type { ReactNode } from 'react';
import './Checkbox.css';

export type CheckboxProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
  disabled?: boolean;
  className?: string;
};

/**
 * A checkbox with its label: a 13px rounded box that fills with ink and
 * shows a tick when checked. A real checkbox underneath, for the keyboard
 * and screen readers.
 */
export function Checkbox({ checked, onChange, label, disabled = false, className }: CheckboxProps) {
  return (
    <label className={`sd-checkbox${className ? ` ${className}` : ''}`} data-disabled={disabled || undefined}>
      <input className="sd-checkbox__input" type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="sd-checkbox__box" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
          <path d="m5.5 12.5 4 4 9-9" />
        </svg>
      </span>
      <span className="sd-checkbox__label">{label}</span>
    </label>
  );
}
