/*
 * Settings › Account › Where you're logged in: this device's row until the
 * backend lists the account's sessions (docs/12 C-B15). What it can say
 * without one: the browser and system from the user agent, a place from the
 * time zone (a city, not a measured location), and when this device first
 * opened the app, kept here, standing in for when it signed in.
 */

const FIRST_SEEN = 'sd.device.firstSeen';

export type ThisDevice = { name: string; place: string; since: string };

function browserName(ua: string): string {
  if (/Electron\//.test(ua)) return 'Desktop app';
  if (/Edg\//.test(ua)) return 'Edge';
  if (/Firefox\//.test(ua)) return 'Firefox';
  if (/Chrome\//.test(ua)) return 'Chrome';
  if (/Safari\//.test(ua)) return 'Safari';
  return 'Browser';
}

function systemName(ua: string): string {
  if (/iPhone|iPad/.test(ua)) return 'iOS';
  if (/Android/.test(ua)) return 'Android';
  if (/Mac OS X|Macintosh/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'Windows';
  if (/Linux/.test(ua)) return 'Linux';
  return '';
}

/** "Europe/London" → "London"; "America/Argentina/Buenos_Aires" → "Buenos Aires". */
function placeFromZone(zone: string | undefined): string {
  const city = zone?.split('/').pop()?.replace(/_/g, ' ');
  return city && city !== 'UTC' ? city : 'Unknown';
}

function firstSeen(now: Date): Date {
  try {
    const kept = window.localStorage.getItem(FIRST_SEEN);
    if (kept && !Number.isNaN(Date.parse(kept))) return new Date(kept);
    window.localStorage.setItem(FIRST_SEEN, now.toISOString());
  } catch {
    // Not kept: today stands in.
  }
  return now;
}

export function thisDevice(now = new Date()): ThisDevice {
  const ua = navigator.userAgent;
  const system = systemName(ua);
  const browser = browserName(ua);
  return {
    name: system ? `${browser} on ${system}` : browser,
    place: placeFromZone(Intl.DateTimeFormat().resolvedOptions().timeZone),
    since: firstSeen(now).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
  };
}
