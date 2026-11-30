import { useId } from 'react';
import { motion } from 'motion/react';
import { IconFrame, softSpring, type AnimatedIconProps } from './IconFrame';

const backCard = {
  rest: { x: 0, y: 0, rotate: 0, transition: softSpring },
  hover: { x: 1.6, y: -0.8, rotate: 9, transition: softSpring },
};
const frontCard = {
  rest: { x: 0, y: 0, rotate: 0, transition: softSpring },
  hover: { x: -1, y: 0.6, rotate: -7, transition: softSpring },
};

/**
 * Two overlapping cards. Hover: they fan apart.
 * The back card is masked by the front card's shape (not painted over), so the
 * icon stays correct on any background, including the hover tint.
 */
export function BoardsIcon(props: AnimatedIconProps) {
  const maskId = `boards-mask-${useId()}`;
  return (
    <IconFrame {...props}>
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="-4" y="-4" width="32" height="32">
          <rect x="-4" y="-4" width="32" height="32" fill="white" stroke="none" />
          {/* Front card grown by the stroke width, moving exactly like the front card. */}
          <motion.rect
            x="3.2" y="7.7" width="13.6" height="13.6" rx="3.8"
            fill="black" stroke="none"
            variants={frontCard}
          />
        </mask>
      </defs>
      <g mask={`url(#${maskId})`}>
        <motion.rect x="8" y="3.5" width="12" height="12" rx="3" variants={backCard} />
      </g>
      <motion.rect x="4" y="8.5" width="12" height="12" rx="3" variants={frontCard} />
    </IconFrame>
  );
}
