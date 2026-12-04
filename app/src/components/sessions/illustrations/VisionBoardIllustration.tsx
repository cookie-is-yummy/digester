import { MEDIA_VIEWBOX_SIZE } from './frame';
import visionBoard from './vision-board.png';

/*
 * Vision board: a sheet with shapes pinned and linked on it. The design has
 * this as a bitmap (the "Monet Moodboard" card in ask.svg); this is that
 * bitmap, cropped to the drawing with its background made transparent, at
 * the same place and size (305 x 206 bitmap px at 0.473611 units each).
 */
const PLACE = { x: 47.36110, y: 15.15555, width: 144.45136, height: 97.56387 };

export function VisionBoardIllustration() {
  return (
    <svg
      viewBox={`0 0 ${MEDIA_VIEWBOX_SIZE.width} ${MEDIA_VIEWBOX_SIZE.height}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <image href={visionBoard} {...PLACE} />
    </svg>
  );
}
