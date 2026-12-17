import { motion } from 'motion/react';
import { IconFrame, Pivot, iconSpring, iconViewBox, type AnimatedIconProps } from './IconFrame';

const M = 'matrix(1,0,0,0.999999,479.767304,36.44568)';

// Both hands turn about the clock's centre, a little back in time: the
// minute hand further than the hour hand.
const CENTER = { cx: 58.577, cy: 342.0 };
const hand = (deg: number) => ({
  rest: { rotate: 0, transition: iconSpring },
  hover: { rotate: deg, transition: iconSpring },
});

/** Clock. Hover: the hands turn back a little. */
export function HistoryIcon(props: AnimatedIconProps) {
  return (
    <IconFrame {...props} viewBox={iconViewBox(348.04)}>
      <g strokeWidth={2.5}>
        <circle transform={M} cx={-421.19} cy={305.558} r={11.741} />
        <motion.g variants={hand(-40)}>
          <Pivot {...CENTER} />
          <path transform={M} d="M-421.19,299.029L-421.19,305.558" />
        </motion.g>
        <motion.g variants={hand(-15)}>
          <Pivot {...CENTER} />
          <path transform={M} d="M-421.19,305.558L-416.726,307.833" />
        </motion.g>
      </g>
    </IconFrame>
  );
}
