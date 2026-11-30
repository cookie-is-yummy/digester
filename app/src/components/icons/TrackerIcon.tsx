import { motion } from 'motion/react';
import { IconFrame, type AnimatedIconProps } from './IconFrame';

/** Chart axes with a rising line. Hover: the line redraws from the left. */
export function TrackerIcon(props: AnimatedIconProps) {
  return (
    <IconFrame {...props}>
      <path d="M4.5 4.5v15h15" />
      <motion.path
        d="M8 15l3.25-3.75 2.75 2.25 4.5-5.5"
        variants={{
          rest: { pathLength: 1, opacity: 1, transition: { duration: 0.2 } },
          hover: {
            pathLength: [0, 1],
            opacity: [0.2, 1],
            transition: { duration: 0.55, ease: 'easeOut' },
          },
        }}
      />
    </IconFrame>
  );
}
