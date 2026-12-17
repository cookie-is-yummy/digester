// What digest://app answers (search-loop A-063): the built app's files, and every request under /app passed to
// the backend with the launch secret. The page never learns the backend's port or the secret.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const SCHEME = 'digest';
const ORIGIN = 'digest://app';
const HEADER = 'x-digestr-launch';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon', '.webp': 'image/webp' };
// What the page may load and reach. Its own files and /app; pictures and players of other sites (cards, embeds);
// nothing of another site runs as script in the app's own page.
const CSP = ["default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob: https:", "media-src 'self' blob: https:", "font-src 'self' data:", "connect-src 'self'", 'frame-src https:', "object-src 'none'", "base-uri 'none'", "form-action 'none'"].join('; ');
const DROP_UP = new Set(['host', 'origin', 'referer', 'cookie', 'connection', 'content-length', 'transfer-encoding', HEADER]);
const DROP_DOWN = new Set(['connection', 'keep-alive', 'transfer-encoding']);
const json = (status, error) => new Response(JSON.stringify({ error }), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

/**
 * @param {{dist: string, spool: string, backend: () => {port: number|null, secret: string|null}}} how
 * @returns {(request: Request) => Promise<Response>}
 */
function handler(how) {
  const dist = path.resolve(how.dist);

  async function file(request, url) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 });
    let name;
    try {
      name = decodeURIComponent(url.pathname);
    } catch {
      return new Response(null, { status: 400 });
    }
    const at = path.join(dist, name === '/' ? 'index.html' : name);
    if (!at.startsWith(dist + path.sep)) return new Response(null, { status: 404 });
    let data;
    try {
      data = await fs.promises.readFile(at);
    } catch {
      return new Response(null, { status: 404 });
    }
    const headers = { 'Content-Type': TYPES[path.extname(at)] ?? 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    if (path.extname(at) === '.html') headers['Content-Security-Policy'] = CSP;
    return new Response(request.method === 'HEAD' ? null : data, { status: 200, headers });
  }

  async function pass(request, url) {
    // Only the app's own page may ask. A player or page of another site framed inside the window is refused
    // before the backend hears of it: a request it makes carries its own origin or referrer.
    const from = request.headers.get('origin');
    const ref = request.referrer || request.headers.get('referer') || '';
    if ((from && from !== ORIGIN) || (ref && !ref.startsWith(`${ORIGIN}/`))) return json(403, 'not allowed');
    const { port, secret } = how.backend();
    if (!port || !secret) return json(503, 'The app is still starting. Try again in a moment.');

    const headers = {};
    request.headers.forEach((value, name) => {
      if (!DROP_UP.has(name.toLowerCase())) headers[name] = value;
    });
    Object.assign(headers, { host: `127.0.0.1:${port}`, origin: ORIGIN, [HEADER]: secret });

    // The backend reads a body by its length. A page's request through a custom scheme carries none, so the body
    // is written to a file of the app's own first (never held in memory: an export is large) and sent from there.
    let spooled = null;
    if (request.body && request.method !== 'GET' && request.method !== 'HEAD') {
      await fs.promises.mkdir(how.spool, { recursive: true, mode: 0o700 });
      spooled = path.join(how.spool, crypto.randomBytes(12).toString('hex'));
      try {
        await pipeline(Readable.fromWeb(request.body), fs.createWriteStream(spooled, { mode: 0o600 }));
      } catch {
        await fs.promises.rm(spooled, { force: true });
        return json(499, 'The request was stopped.');
      }
      headers['content-length'] = String((await fs.promises.stat(spooled)).size);
    } else if (request.method !== 'GET' && request.method !== 'HEAD') headers['content-length'] = '0';
    const done = () => (spooled ? fs.promises.rm(spooled, { force: true }) : Promise.resolve());

    return new Promise((resolve) => {
      const up = http.request({ host: '127.0.0.1', port, method: request.method, path: url.pathname + url.search, headers }, (got) => {
        const out = new Headers();
        for (const [name, value] of Object.entries(got.headers)) {
          if (DROP_DOWN.has(name) || name.startsWith('access-control-')) continue; // the page is same-origin here
          out.set(name, Array.isArray(value) ? value.join(', ') : String(value));
        }
        if (!out.has('cache-control')) out.set('cache-control', 'no-store'); // an answer of the backend is never kept by the window
        const status = got.statusCode ?? 502;
        const empty = request.method === 'HEAD' || status === 204 || status === 304;
        // as it comes, and no faster than the page reads; when the page stops reading, so does the backend
        const body = empty ? null : Readable.toWeb(got);
        if (empty) got.resume();
        got.on('close', () => up.destroy());
        resolve(new Response(body, { status, headers: out }));
      });
      up.on('error', () => resolve(json(502, "The app's own server did not answer.")));
      up.on('close', done);
      request.signal?.addEventListener('abort', () => up.destroy());
      if (spooled) fs.createReadStream(spooled).pipe(up);
      else up.end();
    });
  }

  return async (request) => {
    let url;
    try {
      url = new URL(request.url);
    } catch {
      return new Response(null, { status: 400 });
    }
    if (url.protocol !== `${SCHEME}:` || url.host !== 'app') return new Response(null, { status: 404 });
    return url.pathname === '/app' || url.pathname.startsWith('/app/') ? pass(request, url) : file(request, url);
  };
}

module.exports = { handler, SCHEME, ORIGIN };
