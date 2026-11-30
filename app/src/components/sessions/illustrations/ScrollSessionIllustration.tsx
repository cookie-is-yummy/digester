import { MEDIA_VIEWBOX_SIZE } from './frame';

/*
 * Scroll session: a strip of film standing on its end and a fan of portrait
 * thumbnails (reels), dropped loosely side by side and joined by a thin link,
 * in the vision board's manner: white pieces with hairline edges and soft
 * colour (its green, coral, blue and peach), slightly askew.
 */
const EDGE = 'rgb(230,221,216)';
const HOLE = 'rgb(239,233,229)';
const GREEN = 'rgb(103,216,146)';
const CORAL = 'rgb(241,131,116)';
const BLUE = 'rgb(146,196,227)';
const PEACH = 'rgb(244,205,153)';

const DRAWING = 'translate(122 62) scale(0.84) translate(-124 -62)';

/** The film: 30 x 94, sprocket holes down both sides, three frames. */
function FilmStrip() {
  const holes = Array.from({ length: 12 }, (_, i) => 4.5 + i * 7.6);
  const frames = [
    { y: 5, fill: BLUE },
    { y: 34.5, fill: PEACH },
    { y: 64, fill: CORAL },
  ];
  return (
    <g transform="translate(58 17) rotate(-7 15 47)">
      <rect x="0" y="0" width="30" height="94" rx="2.4" fill="white" stroke={EDGE} strokeWidth="0.9" />
      {holes.map((y) => (
        <g key={y}>
          <rect x="2.1" y={y} width="2.6" height="3.4" rx="0.8" fill={HOLE} />
          <rect x="25.3" y={y} width="2.6" height="3.4" rx="0.8" fill={HOLE} />
        </g>
      ))}
      {frames.map((f) => (
        <rect key={f.y} x="6.6" y={f.y} width="16.8" height="25" rx="1.6" fill={f.fill} />
      ))}
      {/* A sun and hill in the middle frame. */}
      <circle cx="18.6" cy="41.2" r="2.6" fill="white" fillOpacity="0.85" />
      <path
        d="M6.6,55.5L12.6,47.8L17.2,52.6L19.6,50.2L23.4,54.4L23.4,57.9C23.4,58.8 22.7,59.5 21.8,59.5L8.2,59.5C7.3,59.5 6.6,58.8 6.6,57.9Z"
        fill="white"
        fillOpacity="0.7"
      />
    </g>
  );
}

/** One reel: a 33 x 56 card with a coloured picture inside. */
function Reel({ fill, angle, dx, play = false }: { fill: string; angle: number; dx: number; play?: boolean }) {
  return (
    <g transform={`rotate(${angle} 151 112) translate(${dx} 0)`}>
      <rect x="134.5" y="50" width="33" height="56" rx="4" fill="white" stroke={EDGE} strokeWidth="0.9" />
      <rect x="136.6" y="52.1" width="28.8" height="51.8" rx="2.8" fill={fill} />
      {play && (
        <>
          <circle cx="151" cy="76.5" r="6.2" fill="white" fillOpacity="0.9" />
          <path d="M149.2,73.6L154.2,76.5L149.2,79.4Z" fill={fill} />
          <rect x="139.4" y="98.4" width="23.2" height="1.4" rx="0.7" fill="white" fillOpacity="0.55" />
          <rect x="139.4" y="98.4" width="9" height="1.4" rx="0.7" fill="white" />
        </>
      )}
    </g>
  );
}

export function ScrollSessionIllustration() {
  return (
    <svg viewBox={`0 0 ${MEDIA_VIEWBOX_SIZE.width} ${MEDIA_VIEWBOX_SIZE.height}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {/* Drawn a little large, then set into the vision board's area (about 47-192 across, 15-113 down). */}
      <g transform={DRAWING}>
        <FilmStrip />
        {/* The link between them, with a ring at each end, as the board's are. */}
        <path d="M95,46C108,40 112,58 124,52" fill="none" stroke={EDGE} strokeWidth="0.9" />
        <circle cx="95" cy="46" r="1.9" fill="white" stroke={EDGE} strokeWidth="0.9" />
        <circle cx="124" cy="52" r="1.9" fill="white" stroke={EDGE} strokeWidth="0.9" />
        <Reel fill={PEACH} angle={-17} dx={-6} />
        <Reel fill={BLUE} angle={14} dx={9} />
        <Reel fill={GREEN} angle={-2} dx={1} play />
      </g>
    </svg>
  );
}
