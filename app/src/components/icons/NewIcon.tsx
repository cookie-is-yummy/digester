import { motion } from 'motion/react';
import { IconFrame, Pivot, iconSpring, iconViewBox, type AnimatedIconProps } from './IconFrame';

const LINE = 'M-430.032,100L-411.389,100';

/** Plus. Hover: turns a quarter. */
export function NewIcon(props: AnimatedIconProps) {
  return (
    <IconFrame {...props} viewBox={iconViewBox(132.32)}>
      <motion.g variants={{ rest: { rotate: 0, transition: iconSpring }, hover: { rotate: 90, transition: iconSpring } }}>
        <Pivot cx={58.58} cy={124.44} />
        <path transform="matrix(1,0,0,0.999999,479.287232,24.444813)" d={LINE} strokeWidth={2.5} />
        <path transform="matrix(0,-0.999999,1,0,-41.423049,-296.26519)" d={LINE} strokeWidth={2.5} />
      </motion.g>
    </IconFrame>
  );
}
