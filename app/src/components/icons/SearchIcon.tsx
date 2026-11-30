import { motion } from 'motion/react';
import { FullBox, IconFrame, type AnimatedIconProps } from './IconFrame';

/** Magnifier. Hover: a quick "looking around" wiggle about the lens. */
export function SearchIcon(props: AnimatedIconProps) {
  return (
    <IconFrame {...props}>
      <motion.g
        style={{ originX: 11 / 24, originY: 11 / 24 }}
        variants={{
          rest: { rotate: 0, scale: 1, transition: { duration: 0.25 } },
          hover: {
            rotate: [0, -18, 12, -5, 0],
            scale: [1, 1.08, 1.08, 1.04, 1.04],
            transition: { duration: 0.6, ease: 'easeInOut' },
          },
        }}
      >
        <FullBox />
        <circle cx="11" cy="11" r="6.5" />
        <path d="M16 16l4 4" />
      </motion.g>
    </IconFrame>
  );
}
