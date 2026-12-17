import { motion } from 'motion/react';
import { IconFrame, iconSpring, iconViewBox, type AnimatedIconProps } from './IconFrame';

// Drawn about the icon box's centre (58.6, 340.04), in the same units and stroke as the others.
const line = (dx: number) => ({
  rest: { x: 0, transition: iconSpring },
  hover: { x: dx, transition: iconSpring },
});

/** A page with lines on it. Hover: the last line is written a little further. */
export function ContextIcon(props: AnimatedIconProps) {
  return (
    <IconFrame {...props} viewBox={iconViewBox(348.04)}>
      <g strokeWidth={2.5}>
        <rect x={48.6} y={328.3} width={20} height={23.5} rx={3.6} />
        <path d="M53.4,334.6L63.8,334.6" />
        <path d="M53.4,340L63.8,340" />
        <motion.path d="M53.4,345.4L57.4,345.4" variants={line(2.4)} />
      </g>
    </IconFrame>
  );
}
