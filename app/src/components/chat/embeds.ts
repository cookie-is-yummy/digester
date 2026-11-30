import type { MediaPreview } from './types';

/** The player a media card pops out: where it loads from and its shape. */
export type EmbedInfo = { src: string; /** Width over height. */ aspect: number };

/*
 * The one place the app reads YouTube and Instagram links: to find a video's
 * player and thumbnail when the answer doesn't give them. Both players are
 * the sites' own embeds, loaded only when the person opens one.
 */

function parse(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

/** "https://www.youtube.com/watch?v=abc" → { id: "abc", short: false }. */
function youTubeVideo(url: URL): { id: string; short: boolean } | null {
  const host = url.hostname.replace(/^(www|m)\./, '');
  if (host === 'youtu.be') return url.pathname.slice(1) ? { id: url.pathname.slice(1), short: false } : null;
  if (host !== 'youtube.com') return null;
  const v = url.searchParams.get('v');
  if (v) return { id: v, short: false };
  const m = url.pathname.match(/^\/(shorts|embed|live)\/([^/?#]+)/);
  return m ? { id: m[2], short: m[1] === 'shorts' } : null;
}

/** "https://www.instagram.com/reel/abc/" → "https://www.instagram.com/reel/abc/". */
function instagramPost(url: URL): string | null {
  if (url.hostname.replace(/^www\./, '') !== 'instagram.com') return null;
  const m = url.pathname.match(/^\/(?:[^/]+\/)?(reel|reels|p|tv)\/([^/?#]+)/);
  return m ? `https://www.instagram.com/${m[1] === 'p' ? 'p' : 'reel'}/${m[2]}/` : null;
}

/** The player for a card, or null if the site has none to embed. */
export function embedFor(media: MediaPreview): EmbedInfo | null {
  const portrait = media.kind === 'reel' ? 9 / 16 : 16 / 9;
  if (media.embedUrl) return { src: media.embedUrl, aspect: portrait };
  const url = parse(media.url);
  if (!url) return null;
  const yt = youTubeVideo(url);
  if (yt) {
    const id = encodeURIComponent(yt.id);
    return { src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`, aspect: yt.short ? 9 / 16 : 16 / 9 };
  }
  const ig = instagramPost(url);
  if (ig) return { src: `${ig}embed/`, aspect: 9 / 16 };
  return null;
}

/** The card's picture: the one given, or a YouTube video's own thumbnail. */
export function thumbnailFor(media: MediaPreview): string | undefined {
  if (media.image) return media.image;
  const url = parse(media.url);
  const yt = url && youTubeVideo(url);
  return yt ? `https://i.ytimg.com/vi/${encodeURIComponent(yt.id)}/hqdefault.jpg` : undefined;
}

/**
 * What the in-app browser loads for a link. YouTube and Instagram pages
 * won't show inside another site, but their players will, so a video or
 * post opens as its player; anything else loads as it is.
 */
export function browsableUrl(url: string): string {
  const u = parse(url);
  if (!u) return url;
  const yt = youTubeVideo(u);
  if (yt) return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(yt.id)}?rel=0`;
  const ig = instagramPost(u);
  if (ig) return `${ig}embed/`;
  return url;
}
