import { chromeRem } from '../../styles/scale';

/*
 * The prompt box's icons, copied from the design file (ask.svg): the paths
 * are unchanged and drawn at the design's size (1 design unit = 1.0557px).
 */

/** "+": 9 design units across, 1-unit stroke. */
export function PlusIcon() {
  return (
    <svg style={{ width: chromeRem(16.89), height: chromeRem(16.89) }} viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth={32} strokeLinecap="round" aria-hidden="true">
      <path d="M256,112L256,400" />
      <path d="M400,256L112,256" />
    </svg>
  );
}

/** Microphone (dictation). */
export function MicIcon() {
  return (
    <svg style={{ width: chromeRem(14.29), height: chromeRem(14.29) }} viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth={32} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M192,448L320,448" />
      <path d="M384,208L384,240C384,310.4 326.4,368 256,368C185.6,368 128,310.4 128,240L128,208" />
      <path d="M256,368L256,448" />
      <path d="M256,64C255.893,63.999 255.786,63.999 255.679,63.999C220.745,63.999 191.999,92.745 191.999,127.679C191.999,127.786 191.999,127.893 192,128L192,239C192,274.2 221,304 256,304C291,304 320,275 320,239L320,128C320,92 292,64 256,64Z" />
    </svg>
  );
}

/**
 * Voice mode: five white bars, tallest in the middle, inside the dark
 * circle. Positions and lengths are the design's; the design's strokes vary
 * (0.35 to 1.04 units), so every bar now takes the outer bars' 1.04 (1.3px).
 */
export function VoiceBarsIcon() {
  const bars = [
    { x: 721.65, h: 1.52 },
    { x: 723.82, h: 5.56 },
    { x: 726.0, h: 7.56 },
    { x: 728.17, h: 5.56 },
    { x: 730.35, h: 1.52 },
  ];
  const cy = 365.23;
  const stroke = 1.04;
  return (
    <svg style={{ width: chromeRem(27.45), height: chromeRem(27.45) }} viewBox="713 352.23 26 26" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" aria-hidden="true">
      {bars.map((b) => (
        <line key={b.x} x1={b.x} x2={b.x} y1={cy - b.h / 2} y2={cy + b.h / 2} />
      ))}
    </svg>
  );
}

/** Send: an arrow pointing up, drawn to match the other prompt-box icons. */
export function SendArrowIcon() {
  return (
    <svg style={{ width: chromeRem(13.51), height: chromeRem(13.51) }} viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth={44} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M112,244L256,100L400,244" />
      <path d="M256,120L256,412" />
    </svg>
  );
}

/** A filled square: stops an answer while it's written (the send button's place, A-013 F1). */
export function StopSquareIcon() {
  return (
    <svg style={{ width: chromeRem(9.5), height: chromeRem(9.5) }} viewBox="0 0 10 10" aria-hidden="true">
      <rect x="0" y="0" width="10" height="10" rx="2" fill="currentColor" />
    </svg>
  );
}

/** Magnifier for a button that searches (the self-feed's send). Same size and stroke as the send arrow. */
export function SearchGlyph() {
  return (
    <svg style={{ width: chromeRem(13.51), height: chromeRem(13.51) }} viewBox="40 40 432 432" fill="none" stroke="currentColor" strokeWidth={44} strokeLinecap="round" aria-hidden="true">
      <circle cx="226" cy="226" r="140" />
      <path d="M330,330L430,430" />
    </svg>
  );
}
