import { rem } from '../../styles/scale';
import type { AnimatedIconProps } from './IconFrame';

/**
 * Stacked cards, the newest in front: a feed. Marks a scroll session's row in
 * the sidebar, and matches the scroll-session choice under the prompt box
 * (ScrollModeGlyph). Drawn on a 16-unit grid; it doesn't animate, since a
 * row's flags fade out on hover.
 */
export function FeedIcon({ size = 14.67, className }: AnimatedIconProps) {
  return (
    <svg
      width={rem(size)}
      height={rem(size)}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <rect x="3.6" y="5" width="8.8" height="9" rx="1.8" />
      <path d="M5.4 2.6h5.2" />
    </svg>
  );
}
