import { AnimatePresence, motion, useIsPresent } from 'motion/react';
import type { ReactNode } from 'react';
import './BlurSwap.css';

/** Out of focus and faded: where the old content goes and the new one comes from. */
const HIDDEN = { opacity: 0, filter: 'blur(6px)' };
const SHOWN = { opacity: 1, filter: 'blur(0px)' };
const FADE = { duration: 0.3, ease: [0.3, 0, 0.2, 1] as const };

export type BlurSwapProps = {
  /** What's showing. When it changes, the old content blurs out as the new one blurs in, in the same place. */
  swapKey: string;
  children: ReactNode;
  /** 'span' inside a heading or a line of text; 'div' (the default) elsewhere. */
  as?: 'div' | 'span';
  className?: string;
};

/**
 * A crossfade with a blur, for content that changes with a switch (the Chat ·
 * Scroll session toggle): both copies sit in one grid cell while it runs, so
 * nothing jumps, and the old copy is hidden from screen readers and can't be
 * clicked as it goes. Nothing moves on first render.
 */
export function BlurSwap({ swapKey, children, as = 'div', className }: BlurSwapProps) {
  const Box = as === 'span' ? motion.span : motion.div;
  return (
    <Box className={`sd-blur-swap${className ? ` ${className}` : ''}`}>
      <AnimatePresence initial={false}>
        <Layer key={swapKey} as={as}>
          {children}
        </Layer>
      </AnimatePresence>
    </Box>
  );
}

function Layer({ as, children }: { as: 'div' | 'span'; children: ReactNode }) {
  const present = useIsPresent();
  const Box = as === 'span' ? motion.span : motion.div;
  return (
    <Box
      className="sd-blur-swap__layer"
      initial={HIDDEN}
      animate={SHOWN}
      exit={HIDDEN}
      transition={FADE}
      aria-hidden={present ? undefined : true}
      inert={!present || undefined}
    >
      {children}
    </Box>
  );
}
