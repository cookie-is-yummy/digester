import { useRef, type ReactNode } from 'react';
import { Tooltip } from '../tooltip/Tooltip';
import { useRowEngagement } from '../sidebar/useRowEngagement';

export type PromptIconButtonProps = {
  /** Names the feature: the tooltip text and the accessible name, e.g. "Dictation". */
  label: string;
  icon: ReactNode;
  onClick?: () => void;
  /** "ghost": a soft circle appears on hover. "solid": the dark voice-mode circle. */
  variant?: 'ghost' | 'solid';
  className?: string;
  /** Shown but not pressable (a message over the limit). */
  disabled?: boolean;
};

/**
 * A round icon button in the prompt box. Hovering (or focusing it from the
 * keyboard) shows a small container above it describing the feature.
 */
export function PromptIconButton({ label, icon, onClick, variant = 'ghost', className, disabled }: PromptIconButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const { engaged, rowHandlers, focusHandlers } = useRowEngagement();

  return (
    <>
      <button
        ref={ref}
        type="button"
        className={`sd-prompt-button sd-prompt-button--${variant}${className ? ` ${className}` : ''}`}
        aria-label={label}
        aria-disabled={disabled || undefined}
        data-engaged={engaged || undefined}
        onClick={disabled ? undefined : onClick}
        {...rowHandlers}
        {...focusHandlers}
      >
        {icon}
      </button>
      <Tooltip anchorRef={ref} engaged={engaged} label={label} />
    </>
  );
}
