import { motion } from 'motion/react';
import { IconFrame, iconSpring, iconViewBox, type AnimatedIconProps } from './IconFrame';

const PRONG = 'M-420.484,351.524L-416.166,347.206';

// Each prong is drawn from the plug's face outwards, so trimming the path
// (pathLength) shortens it towards the plug.
const prong = {
  rest: { pathLength: 1, transition: iconSpring },
  hover: { pathLength: 0.55, transition: iconSpring },
};

/**
 * A plug on the diagonal. Hover: the plug pushes in towards the top right
 * and its prongs shorten, as if going into the socket.
 */
export function PluginsIcon(props: AnimatedIconProps) {
  return (
    <IconFrame {...props} viewBox={iconViewBox(506.19)}>
      <g strokeWidth={2.5}>
        <motion.g variants={{ rest: { x: 0, y: 0, transition: iconSpring }, hover: { x: 1.2, y: -1.2, transition: iconSpring } }}>
          <motion.path variants={prong} transform="matrix(1,0,0,0.999999,479.812531,143.704885)" d={PRONG} />
          <motion.path variants={prong} transform="matrix(1,0,0,0.999999,484.130437,148.022787)" d={PRONG} />
          <path
            transform="matrix(1,0,0,0.999999,479.812531,143.704885)"
            d="M-422.442,349.485L-413.603,358.324C-413.603,358.324 -415.984,360.705 -418.07,362.791C-419.769,364.489 -422.523,364.489 -424.221,362.791C-425.092,361.921 -426.039,360.973 -426.909,360.103C-428.608,358.404 -428.608,355.65 -426.909,353.952C-424.823,351.866 -422.442,349.485 -422.442,349.485"
          />
        </motion.g>
        <path transform="matrix(1,0,0,0.999999,470.311854,158.04783)" d={PRONG} />
      </g>
    </IconFrame>
  );
}
