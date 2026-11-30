import { motion } from 'motion/react';
import { IconFrame, Pivot, iconViewBox, type AnimatedIconProps } from './IconFrame';

const M = 'matrix(1,0,0,0.999999,479.767304,36.44568)';

/**
 * Clock. Hover: the hands sweep one turn backwards (back in time).
 * Returning to rest is instant: -360deg and 0deg look the same.
 */
export function HistoryIcon(props: AnimatedIconProps) {
  return (
    <IconFrame {...props} viewBox={iconViewBox(348.04)}>
      <g strokeWidth={2.5}>
        <circle transform={M} cx={-421.19} cy={305.558} r={11.741} />
        <motion.g
          variants={{
            rest: { rotate: 0, transition: { duration: 0 } },
            hover: { rotate: -360, transition: { duration: 0.8, ease: [0.4, 0, 0.2, 1] } },
          }}
        >
          <Pivot cx={58.577} cy={342.0} />
          <path transform={M} d="M-421.19,299.029L-421.19,305.558L-416.726,307.833" />
        </motion.g>
      </g>
    </IconFrame>
  );
}
