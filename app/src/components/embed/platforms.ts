/*
 * The one place the app reads links to media: which site a link is on and,
 * where the site offers one, the player (embed) that shows it inside a card.
 * Each site's own embed is used, with the options it documents to make it
 * quieter (no related videos, light theme, Do Not Track where offered).
 * Anything without a player (a news article, a blog post) is shown as an
 * article card instead.
 */

/** The shape of card a link gets. */
export type EmbedShape =
  /** A landscape video (16:9): YouTube, Vimeo, Twitch. */
  | 'landscape'
  /** Short vertical video (9:16): Reels, TikToks, Shorts. */
  | 'portrait'
  /** A social post whose embed sizes itself: X, Bluesky, Threads. */
  | 'post'
  /** A song, episode or show: Spotify, Apple Podcasts, SoundCloud. */
  | 'audio'
  /** No player: the article's picture and opening lines, which open in the browser. */
  | 'article';

/** How an embed tells the page its height, for those that size themselves (useEmbedHeight.ts). */
export type ResizeProtocol = 'x' | 'bluesky' | 'meta';

export type EmbedPlayer = {
  src: string;
  /**
   * The same player set to start playing as soon as it loads, for sites
   * that offer it (YouTube, Vimeo, TikTok, SoundCloud). Spotify, Apple
   * Podcasts and the social posts have no such option: they wait for a click.
   * The browser may still hold back sound until the person has clicked or
   * typed on the page (its autoplay policy); the desktop app can lift that.
   */
  autoplay?: string;
  /** Width over height, for players with a fixed shape. */
  aspect?: number;
  /** A fixed height (audio), or the height to start at until the embed reports its own. */
  height?: number;
  resize?: ResizeProtocol;
};

export type PlatformId =
  | 'youtube'
  | 'vimeo'
  | 'twitch'
  | 'tiktok'
  | 'instagram'
  | 'x'
  | 'bluesky'
  | 'threads'
  | 'spotify'
  | 'apple-podcasts'
  | 'soundcloud'
  | 'web';

export type EmbedTarget = {
  platform: PlatformId;
  shape: EmbedShape;
  /**
   * The player, or null for an article. For a Bluesky post linked by handle
   * the player needs the account's DID first: `bluesky` says what to look up.
   */
  player: EmbedPlayer | null;
  bluesky?: { handle: string; rkey: string };
};

/** The names shown for each site (logo labels, "Open on …"). */
export const PLATFORM_NAMES: Record<PlatformId, string> = {
  youtube: 'YouTube',
  vimeo: 'Vimeo',
  twitch: 'Twitch',
  tiktok: 'TikTok',
  instagram: 'Instagram',
  x: 'X',
  bluesky: 'Bluesky',
  threads: 'Threads',
  spotify: 'Spotify',
  'apple-podcasts': 'Apple Podcasts',
  soundcloud: 'SoundCloud',
  web: 'the web',
};

export function parseUrl(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

function hostOf(url: URL): string {
  return url.hostname.toLowerCase().replace(/^(www|m|mobile)\./, '');
}

const enc = encodeURIComponent;

/** "https://www.youtube.com/watch?v=abc" → { id: "abc", short: false }. */
export function youTubeVideo(url: URL): { id: string; short: boolean } | null {
  const host = hostOf(url);
  if (host === 'youtu.be') return url.pathname.slice(1) ? { id: url.pathname.slice(1), short: false } : null;
  if (host !== 'youtube.com' && host !== 'youtube-nocookie.com') return null;
  const v = url.searchParams.get('v');
  if (v) return { id: v, short: false };
  const m = url.pathname.match(/^\/(shorts|embed|live)\/([^/?#]+)/);
  return m ? { id: m[2], short: m[1] === 'shorts' } : null;
}

/** "https://www.instagram.com/reel/abc/" → the post's own address, and whether it's a reel. */
export function instagramPost(url: URL): { url: string; reel: boolean } | null {
  if (hostOf(url) !== 'instagram.com') return null;
  const m = url.pathname.match(/^\/(?:[^/]+\/)?(reel|reels|p|tv)\/([^/?#]+)/);
  if (!m) return null;
  const reel = m[1] !== 'p';
  return { url: `https://www.instagram.com/${reel ? 'reel' : 'p'}/${m[2]}/`, reel };
}

type Matcher = (url: URL) => EmbedTarget | null;

/** Each site's link shapes and its player. Order matters only where hosts overlap (none do). */
const MATCHERS: Matcher[] = [
  // YouTube: videos are landscape; Shorts are portrait.
  (url) => {
    const yt = youTubeVideo(url);
    if (!yt) return null;
    // enablejsapi: the player then tells the page that holds it whether it is playing (history/playerState.ts)
    const src = `https://www.youtube-nocookie.com/embed/${enc(yt.id)}?rel=0&playsinline=1&enablejsapi=1`;
    const autoplay = `${src}&autoplay=1`;
    return yt.short
      ? { platform: 'youtube', shape: 'portrait', player: { src, autoplay, aspect: 9 / 16 } }
      : { platform: 'youtube', shape: 'landscape', player: { src, autoplay, aspect: 16 / 9 } };
  },
  // Vimeo: the player without its title, byline and portrait over the video; dnt turns off its tracking.
  (url) => {
    if (hostOf(url) !== 'vimeo.com') return null;
    const id = url.pathname.match(/^\/(?:video\/)?(\d+)/)?.[1];
    if (!id) return null;
    const src = `https://player.vimeo.com/video/${id}?dnt=1&title=0&byline=0&portrait=0`;
    return { platform: 'vimeo', shape: 'landscape', player: { src, autoplay: `${src}&autoplay=1`, aspect: 16 / 9 } };
  },
  // Twitch: a clip (clips.twitch.tv/{slug}, twitch.tv/{channel}/clip/{slug}) or a past broadcast (twitch.tv/videos/{id}).
  // Twitch's players only play inside the site they're told they're on (`parent`), which is this page's.
  (url) => {
    const host = hostOf(url);
    if (host !== 'twitch.tv' && host !== 'clips.twitch.tv' && host !== 'm.twitch.tv') return null;
    const parent = `parent=${enc(typeof window === 'undefined' ? 'localhost' : window.location.hostname)}`;
    const clip = host === 'clips.twitch.tv' ? url.pathname.match(/^\/([^/?#]+)/)?.[1] : url.pathname.match(/^\/[^/]+\/clip\/([^/?#]+)/)?.[1];
    if (clip && clip !== 'embed') {
      const src = `https://clips.twitch.tv/embed?clip=${enc(clip)}&${parent}`;
      return { platform: 'twitch', shape: 'landscape', player: { src: `${src}&autoplay=false`, autoplay: `${src}&autoplay=true`, aspect: 16 / 9 } };
    }
    const video = url.pathname.match(/^\/videos\/(\d+)/)?.[1];
    if (!video) return null;
    const src = `https://player.twitch.tv/?video=v${video}&${parent}`;
    return { platform: 'twitch', shape: 'landscape', player: { src: `${src}&autoplay=false`, autoplay: `${src}&autoplay=true`, aspect: 16 / 9 } };
  },
  // TikTok: the embed player (developers.tiktok.com/doc/embed-player), with the caption and sound name.
  (url) => {
    if (hostOf(url) !== 'tiktok.com') return null;
    const id = url.pathname.match(/\/video\/(\d+)/)?.[1];
    if (!id) return null;
    const src = `https://www.tiktok.com/player/v1/${id}?music_info=1&description=1&rel=0&native_context_menu=0`;
    return { platform: 'tiktok', shape: 'portrait', player: { src, autoplay: `${src}&autoplay=1`, aspect: 9 / 16 } };
  },
  // Instagram: the post's own embed page (header, media, likes); it reports its height.
  (url) => {
    const ig = instagramPost(url);
    if (!ig) return null;
    return { platform: 'instagram', shape: 'portrait', player: { src: `${ig.url}embed/`, height: 620, resize: 'meta' } };
  },
  // X: the post embed widgets.js would make, light, Do Not Track, without the thread above it.
  (url) => {
    const host = hostOf(url);
    if (host !== 'x.com' && host !== 'twitter.com') return null;
    const id = url.pathname.match(/^\/[^/]+\/status(?:es)?\/(\d+)/)?.[1];
    if (!id) return null;
    return {
      platform: 'x',
      shape: 'post',
      player: { src: `https://platform.twitter.com/embed/Tweet.html?id=${id}&theme=light&dnt=true&hideThread=true`, height: 260, resize: 'x' },
    };
  },
  // Bluesky: embed.bsky.app needs the post's at:// address, so a handle is looked up first (useBlueskyPlayer).
  (url) => {
    if (hostOf(url) !== 'bsky.app') return null;
    const m = url.pathname.match(/^\/profile\/([^/]+)\/post\/([^/?#]+)/);
    if (!m) return null;
    const [, actor, rkey] = m;
    if (actor.startsWith('did:')) return { platform: 'bluesky', shape: 'post', player: blueskyPlayer(`${actor}/app.bsky.feed.post/${rkey}`) };
    return { platform: 'bluesky', shape: 'post', player: null, bluesky: { handle: actor, rkey } };
  },
  // Threads: the post's embed page, as Threads' own embed script loads it.
  (url) => {
    const host = hostOf(url);
    if (host !== 'threads.net' && host !== 'threads.com') return null;
    const m = url.pathname.match(/^\/(@[^/]+)\/post\/([^/?#]+)/);
    if (!m) return null;
    return { platform: 'threads', shape: 'post', player: { src: `https://www.threads.com/${m[1]}/post/${m[2]}/embed`, height: 420, resize: 'meta' } };
  },
  // Spotify: the compact player for a song or an episode, the tall one (with its list) for the rest.
  (url) => {
    if (hostOf(url) !== 'open.spotify.com') return null;
    const m = url.pathname.match(/^\/(?:intl-[a-z-]+\/)?(track|episode|album|playlist|show|artist)\/([A-Za-z0-9]+)/);
    if (!m) return null;
    const compact = m[1] === 'track' || m[1] === 'episode';
    return {
      platform: 'spotify',
      shape: 'audio',
      player: { src: `https://open.spotify.com/embed/${m[1]}/${m[2]}?utm_source=generator`, height: compact ? 152 : 352 },
    };
  },
  // Apple Podcasts: the same path on the embed host; an episode (?i=) gets the short player.
  (url) => {
    if (hostOf(url) !== 'podcasts.apple.com') return null;
    if (!/\/podcast\/.*id\d+/.test(url.pathname)) return null;
    const episode = url.searchParams.has('i');
    return {
      platform: 'apple-podcasts',
      shape: 'audio',
      player: { src: `https://embed.podcasts.apple.com${url.pathname}${url.search}`, height: episode ? 175 : 450 },
    };
  },
  // SoundCloud: the classic player, in the app's ink colour, without the waveform comments.
  (url) => {
    if (hostOf(url) !== 'soundcloud.com' || url.pathname.split('/').filter(Boolean).length < 2) return null;
    const params = 'color=%236a4f3f&visual=false&show_comments=false&show_reposts=false&hide_related=true';
    const src = `https://w.soundcloud.com/player/?url=${enc(url.href)}&${params}`;
    return { platform: 'soundcloud', shape: 'audio', player: { src: `${src}&auto_play=false`, autoplay: `${src}&auto_play=true`, height: 166 } };
  },
];

/** The Bluesky player for "did:plc:…/app.bsky.feed.post/…". */
export function blueskyPlayer(path: string): EmbedPlayer {
  return { src: `https://embed.bsky.app/embed/${path}?colorMode=light`, height: 300, resize: 'bluesky' };
}

/**
 * What a link gets: its site, the card's shape and the player. `atUri` is a
 * Bluesky post's at:// address when the data has it, which saves a lookup.
 */
export function embedTarget(link: string, atUri?: string): EmbedTarget {
  if (atUri?.startsWith('at://did:')) return { platform: 'bluesky', shape: 'post', player: blueskyPlayer(atUri.slice('at://'.length)) };
  const url = parseUrl(link);
  if (url) {
    for (const match of MATCHERS) {
      const target = match(url);
      if (target) return target;
    }
  }
  return { platform: 'web', shape: 'article', player: null };
}

/**
 * A video's or post's picture, e.g. while its player loads: the one given;
 * else YouTube's own thumbnail, or an Instagram post's or reel's own picture
 * (its address `/p/{code}/media/` sends the browser on to it; `size` 'small'
 * is about 320px wide, enough for a thumbnail, else about 1080px).
 */
export function posterFor(link: string, image?: string, size: 'small' | 'large' = 'large'): string | undefined {
  if (image) return image;
  const url = parseUrl(link);
  if (!url) return undefined;
  const yt = youTubeVideo(url);
  if (yt) return `https://i.ytimg.com/vi/${enc(yt.id)}/hqdefault.jpg`;
  const ig = instagramPost(url);
  const code = ig?.url.match(/\/(?:p|reel)\/([^/]+)\//)?.[1];
  return code ? `https://www.instagram.com/p/${enc(code)}/media/?size=${size === 'small' ? 'm' : 'l'}` : undefined;
}
