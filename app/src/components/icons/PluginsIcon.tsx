import { motion } from 'motion/react';
import { IconFrame, type AnimatedIconProps } from './IconFrame';

/** A plug on the diagonal. Hover: it pushes in towards the top right. */
export function PluginsIcon(props: AnimatedIconProps) {
  return (
    <IconFrame {...props}>
      <motion.g
        variants={{
          rest: { x: 0, y: 0, transition: { type: 'spring', stiffness: 400, damping: 24 } },
          hover: {
            x: [0, 1.9, 1.3],
            y: [0, -1.9, -1.3],
            transition: { duration: 0.38, ease: 'easeOut' },
          },
        }}
      >
        {/* Drawn upright, then turned so the prongs point to the top right. */}
        <g transform="rotate(45 12 12)">
          <path d="M9.75 7.5V4.25M14.25 7.5V4.25" />
          <path d="M6.5 7.5h11v3.5a5.5 5.5 0 0 1-11 0z" />
          <path d="M12 16.5v4.25" />
        </g>
      </motion.g>
    </IconFrame>
  );
}
