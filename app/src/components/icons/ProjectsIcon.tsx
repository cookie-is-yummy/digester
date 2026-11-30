import { motion } from 'motion/react';
import { IconFrame, softSpring, type AnimatedIconProps } from './IconFrame';

/** A tray with two lids. Hover: the lids lift, the top one further. */
export function ProjectsIcon(props: AnimatedIconProps) {
  return (
    <IconFrame {...props}>
      <motion.path
        d="M8.25 4.25h7.5"
        variants={{
          rest: { y: 0, transition: softSpring },
          hover: { y: -1.8, transition: { ...softSpring, delay: 0.04 } },
        }}
      />
      <motion.path
        d="M6 7.5h12"
        variants={{
          rest: { y: 0, transition: softSpring },
          hover: { y: -0.9, transition: softSpring },
        }}
      />
      <path d="M5 10.75h14v5.25a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z" />
    </IconFrame>
  );
}
