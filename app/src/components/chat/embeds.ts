import { embedTarget, instagramPost as instagramLink, parseUrl, youTubeVideo } from '../embed/platforms';
import type { MediaPreview } from './types';

/** An Instagram post's own address. */
const instagramPost = (url: URL) => instagramLink(url)?.url ?? null;

/** The player a media card pops out: where it loads from and its shape. */
export type EmbedInfo = { src: string; /** Width over height. */ aspect: number };

/*
 * Chat media cards' players and thumbnails, when the answer doesn't give
 * them; the links themselves are read in embed/platforms.ts. Both players are
 * the sites' own embeds, loaded only when the person opens one.
 */

const parse = parseUrl;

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
  // Other sites' video players (Vimeo, TikTok, Twitch), as the feed's cards have them.
  const { shape, player } = embedTarget(media.url);
  if (player && (shape === 'landscape' || shape === 'portrait')) return { src: player.autoplay ?? player.src, aspect: player.aspect ?? portrait };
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
  // Twitch's pages won't show inside another site either; its player will.
  const twitch = embedTarget(url);
  if (twitch.platform === 'twitch' && twitch.player) return twitch.player.src;
  return url;
}
