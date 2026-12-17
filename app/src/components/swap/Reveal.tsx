import type { ReactNode } from 'react';
import './Reveal.css';

export type RevealProps = {
  /** Shown, or folded away. */
  show: boolean;
  children: ReactNode;
};

/**
 * Something in a row that comes and goes with a switch (the permission
 * picker, which a scroll session doesn't have): it blurs out as its width
 * folds to nothing, so what's beside it slides over, and blurs back in the
 * same way. It stays mounted, hidden from screen readers and the keyboard,
 * so its state is kept. The row sets the gap it gives back with
 * `--sd-reveal-gap`.
 */
export function Reveal({ show, children }: RevealProps) {
  return (
    <span className="sd-reveal" data-shown={show || undefined} aria-hidden={show ? undefined : true} inert={!show || undefined}>
      <span className="sd-reveal__inner">{children}</span>
    </span>
  );
}
