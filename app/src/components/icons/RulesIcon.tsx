import { motion } from 'motion/react';
import { IconFrame, iconSpring, iconViewBox, type AnimatedIconProps } from './IconFrame';

const M = 'matrix(0.032001,0,0,0.032001,48.917699,438.424914)';
const TRIANGLE =
  'M320,-29.747C331.2,-29.747 341.7,-23.847 347.4,-14.247L443.4,145.753C449.3,155.653 449.5,167.953 443.8,177.953C438.1,187.953 427.5,194.253 416,194.253L224,194.253C212.5,194.253 201.8,188.053 196.2,178.053C190.6,168.053 190.7,155.753 196.6,145.853L292.6,-14.147C298.3,-23.847 308.8,-29.747 320,-29.747Z';
const CIRCLE =
  'M129.502,336C191.402,336 241.502,386.1 241.502,448C241.502,509.9 191.402,560 129.502,560C67.602,560 17.502,509.9 17.502,448C17.502,386.1 67.602,336 129.502,336Z';
const SQUARE =
  'M454.498,352L566.498,352C588.598,352 606.498,369.9 606.498,392L606.498,504C606.498,526.1 588.598,544 566.498,544L454.498,544C432.398,544 414.498,526.1 414.498,504L414.498,392C414.498,369.9 432.398,352 454.498,352Z';

// Each shape turns a little about its own centre. The wrapping <g> takes the
// rotation so the path keeps its design transform.
const turn = (deg: number) => ({
  rest: { rotate: 0, transition: iconSpring },
  hover: { rotate: deg, transition: iconSpring },
});

/** A triangle over a circle and a rounded square. Hover: the triangle and the square turn a little. */
export function RulesIcon(props: AnimatedIconProps) {
  return (
    <IconFrame {...props} viewBox={iconViewBox(454.79)}>
      <g strokeWidth={78.12} strokeLinecap="butt" strokeMiterlimit={2}>
        <motion.g variants={turn(20)}>
          <path transform={M} d={TRIANGLE} />
        </motion.g>
        <path transform={M} d={CIRCLE} />
        <motion.g variants={turn(-15)}>
          <path transform={M} d={SQUARE} />
        </motion.g>
      </g>
    </IconFrame>
  );
}
