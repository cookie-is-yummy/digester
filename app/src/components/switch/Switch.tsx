import type { ReactNode } from 'react';
import './Switch.css';

export type SwitchProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** The words beside it; clicking them flips it too. Leave out when they're elsewhere, and name it with `labelledBy`. */
  label?: ReactNode;
  /** The id of what names it, when that isn't its own label. */
  labelledBy?: string;
  disabled?: boolean;
  className?: string;
};

/**
 * A small on/off switch with its label, as in selffeed.svg ("Include results
 * outside of my watches and saves"): a pill track with a pill knob that
 * slides across. Off, the track is the guide-line colour; on, it fills with
 * ink. The whole row is one button (role "switch").
 */
export function Switch({ checked, onChange, label, labelledBy, disabled = false, className }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      disabled={disabled}
      className={`sd-switch${className ? ` ${className}` : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="sd-switch__track" aria-hidden="true">
        <span className="sd-switch__knob" />
      </span>
      {label !== undefined && <span className="sd-switch__label">{label}</span>}
    </button>
  );
}
