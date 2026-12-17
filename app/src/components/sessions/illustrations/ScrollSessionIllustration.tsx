import { MEDIA_VIEWBOX_SIZE } from './frame';
import scrollSession from './scroll-session.png';

/*
 * Scroll session: a strip of film running off the top of the card, its middle
 * frame a picture (a sun over two hills). The design has this as a bitmap
 * (scroll_session_diagram.svg); this is that bitmap, cropped to the strip
 * with its background made transparent and the card's baked-in top shadow
 * taken off (the card draws its own), at the same place and size (179 x 275
 * bitmap px at 0.473611 units each).
 */
const PLACE = { x: 77.19859, y: 0, width: 84.77637, height: 130.24302 };

export function ScrollSessionIllustration() {
  return (
    <svg viewBox={`0 0 ${MEDIA_VIEWBOX_SIZE.width} ${MEDIA_VIEWBOX_SIZE.height}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <image href={scrollSession} {...PLACE} />
    </svg>
  );
}
