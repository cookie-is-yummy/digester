import { chromeRem } from '../../styles/scale';

/*
 * Icons for the chat's top bar, from chat1.svg: drawn on a 512 grid with a
 * 32-unit stroke, in the tab's text colour.
 */

const STROKE = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 32,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

/** Answer: books on a shelf (library-outline), 15.75px. */
export function AnswerIcon() {
  return (
    <svg style={{ width: chromeRem(15.75), height: chromeRem(15.75) }} viewBox="0 0 512 512" aria-hidden="true" {...STROKE}>
      <path d="M96,112L96,448C96,456.831 88.831,464 80,464L48,464C39.169,464 32,456.831 32,448L32,112C32,103.169 39.169,96 48,96L80,96C88.831,96 96,103.169 96,112Z" />
      <path d="M112,224L240,224" />
      <path d="M112,400L240,400" />
      <path d="M240,176L240,448C240,456.831 232.831,464 224,464L128,464C119.169,464 112,456.831 112,448L112,176C112,167.169 119.169,160 128,160L224,160C232.831,160 240,167.169 240,176Z" />
      <path d="M352,64L352,448C352,456.831 344.831,464 336,464L272,464C263.169,464 256,456.831 256,448L256,64C256,55.169 263.169,48 272,48L336,48C344.831,48 352,55.169 352,64Z" />
      <path d="M422.46,96.11L382.06,100.36C370.94,101.53 362.88,111.93 364.13,123.46L399.05,445.05C400.31,456.58 410.42,465.05 421.54,463.89L461.94,459.64C473.06,458.47 481.12,448.07 479.87,436.54L445,115C443.69,103.42 433.58,94.94 422.46,96.11Z" />
    </svg>
  );
}

/** Sources: a globe (globe-outline), 14.87px. */
export function SourcesIcon() {
  return (
    <svg style={{ width: chromeRem(14.87), height: chromeRem(14.87) }} viewBox="0 0 512 512" aria-hidden="true" {...STROKE}>
      <path d="M256 48C141.13 48 48 141.13 48 256s93.13 208 208 208 208-93.13 208-208S370.87 48 256 48z" />
      <path d="M256 48c-58.07 0-112.67 93.13-112.67 208S197.93 464 256 464s112.67-93.13 112.67-208S314.07 48 256 48z" />
      <path d="M117.33 117.33c38.24 27.15 86.38 43.34 138.67 43.34s100.43-16.19 138.67-43.34M394.67 394.67c-38.24-27.15-86.38-43.34-138.67-43.34s-100.43 16.19-138.67 43.34" />
      <path d="M256 48v416M464 256H48" />
    </svg>
  );
}
