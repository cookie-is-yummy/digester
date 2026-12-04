import { useId } from 'react';
import { rem } from '../../styles/scale';

export type LogoProps = {
  /** Width in px; the height follows (the logo is 36.43 x 29.97px as drawn). */
  width?: number;
  className?: string;
  /** Accessible name. Leave out when text beside it already names the app. */
  title?: string;
};

/*
 * The logo from ask.svg: two stacked chevrons with a cream-to-terracotta
 * gradient. Paths, transforms and gradients are copied from the design file
 * unchanged; the viewBox crops the artboard to the logo's bounds.
 */
const VIEWBOX = '477.248 169.082 34.504 28.393';
const RATIO = 28.393 / 34.504;

export function Logo({ width = 36.43, className, title }: LogoProps) {
  const id = useId();
  const back = `${id}-back`;
  const front = `${id}-front`;
  const stops = (
    <>
      <stop offset="0" stopColor="rgb(243,225,193)" />
      <stop offset="0.5" stopColor="rgb(243,178,150)" />
      <stop offset="1" stopColor="rgb(227,130,87)" />
    </>
  );
  return (
    <svg
      width={rem(width)}
      height={rem(width * RATIO)}
      viewBox={VIEWBOX}
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <defs>
        <linearGradient id={back} x1="0" y1="0" x2="1" y2="0" gradientUnits="userSpaceOnUse" gradientTransform="matrix(-10.483314,387.117864,-387.117864,-10.483314,340.234698,80.170683)">
          {stops}
        </linearGradient>
        <linearGradient id={front} x1="0" y1="0" x2="1" y2="0" gradientUnits="userSpaceOnUse" gradientTransform="matrix(-14.917723,550.867508,-550.867508,-14.917723,348.793911,179.779126)">
          {stops}
        </linearGradient>
      </defs>
      <g transform="matrix(0.473611,0,0,0.473611,-270.813388,-4.561224)">
        <g transform="matrix(0.162564,0,0,0.162564,1563.890508,348.560932)">
          <path
            d="M297.4,470.6C309.9,483.1 330.2,483.1 342.7,470.6L534.7,278.6C547.2,266.1 547.2,245.8 534.7,233.3C522.2,220.8 501.9,220.8 489.4,233.3L320,402.7L150.6,233.4C138.1,220.9 117.8,220.9 105.3,233.4C92.8,245.9 92.8,266.2 105.3,278.7L297.3,470.7L297.4,470.6Z"
            fill={`url(#${back})`}
          />
        </g>
        <g transform="matrix(0.114241,0,0,0.114241,1579.353993,341.055728)">
          <path
            d="M509.462,224.029C518.502,223.302 527.792,226.392 534.7,233.3C547.2,245.8 547.2,266.1 534.7,278.6L342.7,470.6C330.2,483.1 309.9,483.1 297.4,470.6L297.3,470.7L105.3,278.7C92.8,266.2 92.8,245.9 105.3,233.4C111.599,227.101 119.878,223.978 128.142,224.027L509.462,224.029Z"
            fill={`url(#${front})`}
          />
        </g>
      </g>
    </svg>
  );
}
