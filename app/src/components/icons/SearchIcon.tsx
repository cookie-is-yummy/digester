import { motion } from 'motion/react';
import { IconFrame, Pivot, iconSpring, iconViewBox, type AnimatedIconProps } from './IconFrame';

/** Magnifier. Hover: tilts slightly about the lens. */
export function SearchIcon(props: AnimatedIconProps) {
  return (
    <IconFrame {...props} viewBox={iconViewBox(183.59)}>
      <motion.g
        variants={{
          rest: { rotate: 0, scale: 1, transition: iconSpring },
          hover: { rotate: -12, scale: 1.05, transition: iconSpring },
        }}
      >
        <Pivot cx={57.69} cy={174.2} />
        <g transform="matrix(1,0,0,0.999999,480.071076,24.980911)" strokeWidth={2.5}>
          <circle cx={-422.383} cy={149.218} r={8.433} />
          <path d="M-410.878,160.48L-416.304,155.055" />
        </g>
      </motion.g>
    </IconFrame>
  );
}
