import { useId } from 'react';
import { motion } from 'motion/react';
import { IconFrame, iconSpring, iconViewBox, type AnimatedIconProps } from './IconFrame';

const CARD =
  'M-409.735,246.962L-409.735,256.281C-409.735,258.638 -411.649,260.552 -414.006,260.552L-418.53,260.552C-420.887,260.552 -422.801,258.638 -422.801,256.281L-422.801,246.962C-422.801,244.605 -420.887,242.691 -418.53,242.691L-414.006,242.691C-411.649,242.691 -409.735,244.605 -409.735,246.962Z';
const BACK = 'matrix(0.99514,0.098467,-0.098467,0.995139,501.974934,74.15741)';
const FRONT = 'matrix(0.99716,-0.075307,0.075307,0.997159,450.233991,5.970365)';

const back = {
  rest: { x: 0, y: 0, transition: iconSpring },
  hover: { x: 1, y: -1, transition: iconSpring },
};
const front = {
  rest: { x: 0, y: 0, transition: iconSpring },
  hover: { x: -0.6, y: 0.5, transition: iconSpring },
};

/**
 * Two tilted cards. Hover: they ease apart.
 * In the design the front card is filled with the background colour to hide
 * the back card. Here the back card is masked by the front card's shape
 * instead, which looks the same but stays correct on the hover tint.
 */
export function BoardsIcon(props: AnimatedIconProps) {
  const maskId = `boards-mask-${useId()}`;
  return (
    <IconFrame {...props} viewBox={iconViewBox(293.75)}>
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="30" y="255" width="60" height="60">
          <rect x="30" y="255" width="60" height="60" fill="white" stroke="none" />
          <motion.g variants={front}>
            <path transform={FRONT} d={CARD} fill="black" stroke="none" />
          </motion.g>
        </mask>
      </defs>
      <g strokeWidth={2.5}>
        <g mask={`url(#${maskId})`}>
          <motion.g variants={back}>
            <path transform={BACK} d={CARD} />
          </motion.g>
        </g>
        <motion.g variants={front}>
          <path transform={FRONT} d={CARD} />
        </motion.g>
      </g>
    </IconFrame>
  );
}
