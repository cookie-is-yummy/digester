import type { ReactNode } from 'react';

/**
 * Shared shell for the animated sidebar icons.
 *
 * Icons animate through motion variants named "rest" and "hover". They do not
 * listen for hover themselves: the parent (e.g. SidebarButton) sets
 * `animate="hover"` or `animate="rest"` and the variants propagate down.
 */
export type AnimatedIconProps = {
  size?: number;
  strokeWidth?: number;
  className?: string;
};

export type AnimatedIcon = (props: AnimatedIconProps) => ReactNode;

export function IconFrame({
  size = 20,
  strokeWidth = 1.6,
  className,
  children,
}: AnimatedIconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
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
 * Invisible 24x24 box. Put it inside an animated <g> so the group's bounding
 * box is the whole icon, which makes rotate/scale pivot on the icon's centre
 * (12, 12) instead of the centre of whatever the group happens to draw.
 */
export function FullBox() {
  return <rect x="0" y="0" width="24" height="24" fill="none" stroke="none" />;
}

/** A gentle spring shared by most icons. */
export const softSpring = { type: 'spring', stiffness: 380, damping: 22, mass: 0.7 } as const;
