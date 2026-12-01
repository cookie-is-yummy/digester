import { useRef, type ButtonHTMLAttributes, type ReactNode, type RefObject } from 'react';
import { useRowEngagement } from '../sidebar/useRowEngagement';
import { Tooltip } from './Tooltip';

export type HintButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'children'> & {
  /** Names what it does: the tooltip and the accessible name. */
  label: string;
  /** Where the tooltip shows. */
  placement?: 'above' | 'below';
  /** Its element, for a menu that opens from it; one of its own otherwise. */
  anchorRef?: RefObject<HTMLButtonElement | null>;
  children: ReactNode;
};

/**
 * An icon button that names itself in the prompt box's tooltip when hovered
 * or focused from the keyboard. It sets `data-engaged` meanwhile, for the
 * hover circle; the look is up to `className`.
 */
export function HintButton({ label, placement, anchorRef, children, ...rest }: HintButtonProps) {
  const own = useRef<HTMLButtonElement>(null);
  const ref = anchorRef ?? own;
  const { engaged, rowHandlers, focusHandlers } = useRowEngagement();
  return (
    <>
      <button
        ref={ref}
        type="button"
        aria-label={label}
        data-engaged={engaged || undefined}
        {...rest}
        {...rowHandlers}
        {...focusHandlers}
      >
        {children}
      </button>
      <Tooltip anchorRef={ref} engaged={engaged} label={label} placement={placement} />
    </>
  );
}
