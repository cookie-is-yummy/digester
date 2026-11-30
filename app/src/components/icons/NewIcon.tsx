import { motion } from 'motion/react';
import { FullBox, IconFrame, softSpring, type AnimatedIconProps } from './IconFrame';

/** Plus. Hover: turns a quarter. */
export function NewIcon(props: AnimatedIconProps) {
  return (
    <IconFrame {...props}>
      <motion.g
        variants={{
          rest: { rotate: 0, transition: softSpring },
          hover: { rotate: 90, transition: { type: 'spring', stiffness: 260, damping: 16 } },
        }}
      >
        <FullBox />
        <path d="M12 5v14M5 12h14" />
      </motion.g>
    </IconFrame>
  );
}
