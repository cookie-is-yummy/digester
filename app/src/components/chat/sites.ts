import instagramIcon from './site-icons/instagram.png';
import nytIcon from './site-icons/nyt.png';
import youtubeIcon from './site-icons/youtube.png';

/** How a citation chip names a site, and the logo it shows. */
export type SiteInfo = {
  /** The registrable domain, e.g. "nytimes.com". */
  domain: string;
  /** The short name on the chip, e.g. "nyt". */
  name: string;
  /** Logo URL. */
  icon: string;
};

/**
 * Sites with their own short name or a bundled logo. Any other site is named
 * after its domain ("example" for example.com) and shows its own favicon.
 */
const KNOWN_SITES: Record<string, { name: string; icon?: string }> = {
  'instagram.com': { name: 'instagram', icon: instagramIcon },
  'youtube.com': { name: 'youtube', icon: youtubeIcon },
  'youtu.be': { name: 'youtube', icon: youtubeIcon },
  'nytimes.com': { name: 'nyt', icon: nytIcon },
};

/** Two-part endings where the name is the label before them (bbc.co.uk → "bbc"). */
const TWO_PART_SUFFIXES = new Set([
  'co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'com.au', 'net.au', 'org.au', 'edu.au', 'co.nz', 'co.jp',
  'co.kr', 'co.in', 'com.br', 'com.cn', 'com.hk', 'com.sg', 'com.mx', 'com.tr', 'co.za',
]);

/** "https://cooking.nytimes.com/recipes/1" → "nytimes.com". */
export function registrableDomain(hostname: string): string {
  const labels = hostname.toLowerCase().replace(/\.$/, '').split('.');
  const take = labels.length > 2 && TWO_PART_SUFFIXES.has(labels.slice(-2).join('.')) ? 3 : 2;
  return labels.slice(-take).join('.');
}

export function siteFor(url: string): SiteInfo | null {
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    return null;
  }
  const domain = registrableDomain(host);
  const known = KNOWN_SITES[domain];
  return {
    domain,
    name: known?.name ?? domain.split('.')[0],
    // The site's own favicon: the request goes only to the site the link points at.
    icon: known?.icon ?? `https://${domain}/favicon.ico`,
  };
}

/** Where a link points, without the scheme or "www.": "instagram.com/reel/…". */
export function shortUrl(url: string): string {
  try {
    const u = new URL(url);
    const path = `${u.pathname}${u.search}`.replace(/\/$/, '');
    return `${u.hostname.replace(/^www\./, '')}${path}`;
  } catch {
    return url;
  }
}
