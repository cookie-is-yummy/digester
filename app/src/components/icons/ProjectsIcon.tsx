import { motion } from 'motion/react';
import { IconFrame, iconSpring, iconViewBox, type AnimatedIconProps } from './IconFrame';

const M = 'matrix(1,0,0,0.999999,479.623292,27.33448)';
const BODY =
  'M-430.948,202.636C-431.045,201.968 -430.846,201.291 -430.405,200.781C-429.963,200.27 -429.322,199.977 -428.647,199.977C-424.708,199.977 -417.404,199.977 -413.446,199.977C-412.766,199.977 -412.12,200.275 -411.679,200.791C-411.237,201.308 -411.044,201.992 -411.149,202.664C-411.576,205.373 -412.225,209.489 -412.606,211.905C-412.783,213.034 -413.756,213.866 -414.898,213.868C-418.042,213.873 -424.137,213.882 -427.3,213.887C-428.456,213.889 -429.438,213.041 -429.604,211.896C-429.957,209.462 -430.556,205.338 -430.948,202.636Z';

/** A tray with two lids. Hover: the lids lift a little. */
export function ProjectsIcon(props: AnimatedIconProps) {
  return (
    <IconFrame {...props} viewBox={iconViewBox(235.83)}>
      <g strokeWidth={2.5}>
        <path transform={M} d={BODY} />
        <motion.g variants={{ rest: { y: 0, transition: iconSpring }, hover: { y: -0.9, transition: iconSpring } }}>
          <path transform={M} d="M-429.292,195.665L-412.797,195.665" />
        </motion.g>
        <motion.g variants={{ rest: { y: 0, transition: iconSpring }, hover: { y: -1.8, transition: iconSpring } }}>
          <path transform={M} d="M-426.211,190.931L-415.856,190.931" />
        </motion.g>
      </g>
    </IconFrame>
  );
}
