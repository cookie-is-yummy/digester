import { motion } from 'motion/react';
import { FullBox, IconFrame, type AnimatedIconProps } from './IconFrame';

/**
 * Clock. Hover: the hands sweep one turn backwards (back in time).
 * Returning to rest is instant: -360deg and 0deg look the same.
 */
export function HistoryIcon(props: AnimatedIconProps) {
  return (
    <IconFrame {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <motion.g
        variants={{
          rest: { rotate: 0, transition: { duration: 0 } },
          hover: { rotate: -360, transition: { duration: 0.75, ease: [0.45, 0, 0.2, 1] } },
        }}
      >
        <FullBox />
        <path d="M12 7.5V12l3 2" />
      </motion.g>
    </IconFrame>
  );
}
