import { motion, type Variants } from 'motion/react';
import { IconFrame, type AnimatedIconProps } from './IconFrame';

const hop = (height: number, delay: number): Variants => ({
  rest: { y: 0, transition: { duration: 0.2 } },
  hover: {
    y: [0, -height, 0],
    transition: { duration: 0.42, delay, ease: 'easeInOut' },
  },
});

/** A triangle over a circle and a rounded square. Hover: the shapes hop in turn. */
export function RulesIcon(props: AnimatedIconProps) {
  return (
    <IconFrame {...props}>
      <motion.path d="M12 4.25l3.25 5.5h-6.5z" variants={hop(2.4, 0)} />
      <motion.circle cx="7.75" cy="16.25" r="3" variants={hop(1.8, 0.09)} />
      <motion.rect x="13.25" y="13.25" width="6" height="6" rx="1.6" variants={hop(1.8, 0.18)} />
    </IconFrame>
  );
}
