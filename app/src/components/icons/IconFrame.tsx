import type { ReactNode } from 'react';
import { rem } from '../../styles/scale';

/**
 * Shared shell for the animated sidebar icons.
 *
 * The icon geometry is copied from the design file (Sidebar.svg) unchanged:
 * each shape keeps its original path and transform, and the <svg> viewBox
 * crops the design to a square around the icon. 22 design units = 11px label,
 * so a 29.33-unit box renders at 14.67px and the 2.5-unit strokes at 1.25px.
 *
 * Icons animate through motion variants named "rest" and "hover". They do not
 * listen for hover themselves: the parent (e.g. SidebarButton) sets
 * `animate="hover"` or `animate="rest"` and the variants propagate down.
 */
export type AnimatedIconProps = {
  size?: number;
  className?: string;
};

export type AnimatedIcon = (props: AnimatedIconProps) => ReactNode;

/** Side of the square crop, in design units. */
export const ICON_BOX = 29.333;
/** Horizontal centre shared by every sidebar icon in the design. */
export const ICON_CENTER_X = 58.6;

/**
 * viewBox for an icon whose row label has its baseline at `labelBaseline`
 * (design units). The box is centred on the label's cap height, which keeps
 * each icon's vertical offset from its label exactly as drawn.
 */
export function iconViewBox(labelBaseline: number): string {
  const capCenter = labelBaseline - 0.7275 * 22 / 2; // Inter cap height is 0.7275em
  const x = ICON_CENTER_X - ICON_BOX / 2;
  const y = capCenter - ICON_BOX / 2;
  return `${x.toFixed(3)} ${y.toFixed(3)} ${ICON_BOX} ${ICON_BOX}`;
}

export function IconFrame({
  size = 14.67,
  className,
  viewBox,
  children,
}: AnimatedIconProps & { viewBox: string; children: ReactNode }) {
  return (
    <svg
      width={rem(size)}
      height={rem(size)}
      viewBox={viewBox}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeMiterlimit={1.5}
      className={className}
      aria-hidden="true"
      focusable="false"
      style={{ overflow: 'visible' }}
    >
      {children}
    </svg>
  );
}

/**
 * Invisible square centred on (cx, cy). Put it inside an animated <g> so the
 * group's bounding box is centred there, which makes rotate/scale pivot on
 * that point instead of on the centre of whatever the group draws.
 */
export function Pivot({ cx, cy }: { cx: number; cy: number }) {
  const s = ICON_BOX;
  return <rect x={cx - s / 2} y={cy - s / 2} width={s} height={s} fill="none" stroke="none" />;
}

/** One soft spring for every icon: a small move in, the same move back. */
export const iconSpring = { type: 'spring', stiffness: 300, damping: 24, mass: 0.6 } as const;
