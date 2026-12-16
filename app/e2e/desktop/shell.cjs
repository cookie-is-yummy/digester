// A stand-in for the desktop shell (search-loop A-063, Proposed): what Electron's main process will do, with Node
// alone, so the app's desktop build and the backend's desktop entry can be checked together before any shell
// framework is added. It is a test tool: it serves on a loopback port, where a real shell serves a custom scheme.
//
//   node e2e/desktop/shell.cjs --profile <folder> [--port 4173] [--dist dist-desktop] [--python python3]
//
// What it does, in the order a real shell must:
//   1. makes a secret for this one start and writes it to the backend's stdin, never to its arguments or environment;
//   2. reads the port the backend was given from the backend's first line;
//   3. serves the built app, and passes every request under /app to the backend with the secret, the desktop
//      origin and the backend's own host name added. The page never sees the port or the secret;
//   4. ends the backend by closing its stdin when this process is told to stop.
// With SHELL_ATTACH_PORT and SHELL_ATTACH_SECRET it passes to a backend that already runs (the checks' fixtures).
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const PORT = Number(arg('port', '4173'));
const DIST = path.resolve(__dirname, '..', '..', arg('dist', 'dist-desktop'));
const ORIGIN = 'digest://app';
const HEADER = 'x-digestr-launch';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon', '.webp': 'image/webp' };
const say = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);

let backend = null; // { port, secret }
let child = null;

function startBackend() {
  if (process.env.SHELL_ATTACH_PORT) {
    return Promise.resolve({ port: Number(process.env.SHELL_ATTACH_PORT), secret: process.env.SHELL_ATTACH_SECRET });
  }
  const profile = arg('profile');
  if (!profile) throw new Error('--profile <folder> is needed');
  const secret = crypto.randomBytes(32).toString('hex');
  const entry = path.resolve(__dirname, '..', '..', '..', 'experiments', 'mvp', 'desktop.py');
  child = spawn(arg('python', 'python3'), [entry, '--profile', path.resolve(profile), '--origin', ORIGIN], { stdio: ['pipe', 'pipe', 'inherit'] });
  child.stdin.write(`${JSON.stringify({ secret })}\n`);
  return new Promise((resolve, reject) => {
    let kept = '';
    let port = null;
    child.stdout.on('data', (chunk) => {
      kept += chunk;
      let at;
      while ((at = kept.indexOf('\n')) >= 0) {
        const line = kept.slice(0, at);
        kept = kept.slice(at + 1);
        let said;
        try {
          said = JSON.parse(line);
        } catch {
          continue;
        }
        if (said.event === 'listening') port = said.port;
        else if (said.event === 'ready') resolve({ port, secret });
        else if (said.event === 'error') reject(new Error(`${said.code}: ${said.message}`));
        if (said.event !== 'listening') say({ backend: said.event, code: said.code });
      }
    });
    child.on('exit', (code) => {
      reject(new Error(`the backend ended (${code})`));
      if (server.listening) process.exit(code ?? 1); // a real shell would say so in its window and offer a restart
    });
  });
}

function pass(req, res) {
  // Only this page may ask: another site open in a browser on this computer is refused before the backend hears of it.
  const from = req.headers.origin;
  const own = [`http://127.0.0.1:${PORT}`, `http://localhost:${PORT}`];
  if ((from && !own.includes(from)) || !own.some((o) => o.endsWith(`//${req.headers.host}`))) {
    res.writeHead(403, { 'Content-Type': 'application/json' }).end('{"error":"not allowed"}');
    return;
  }
  const headers = { ...req.headers, host: `127.0.0.1:${backend.port}`, origin: ORIGIN, [HEADER]: backend.secret };
  delete headers.referer;
  delete headers.cookie;
  const up = http.request({ host: '127.0.0.1', port: backend.port, method: req.method, path: req.url, headers }, (got) => {
    const out = { ...got.headers };
    for (const name of Object.keys(out)) if (name.startsWith('access-control-')) delete out[name]; // the page is same-origin here
    res.writeHead(got.statusCode ?? 502, out);
    res.flushHeaders();
    got.on('data', (chunk) => res.write(chunk)); // as it comes: answers and event streams are read while they are written
    got.on('end', () => res.end());
  });
  up.on('error', () => (res.headersSent ? res.destroy() : res.writeHead(502, { 'Content-Type': 'application/json' }).end('{"error":"The app\'s own server did not answer."}')));
  res.on('close', () => up.destroy()); // the page stopped listening (Stop, a closed stream): so does the backend
  req.pipe(up);
}

function file(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();
  const name = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const at = path.join(DIST, name === '/' ? 'index.html' : name);
  if (!at.startsWith(DIST + path.sep) || !fs.existsSync(at) || !fs.statSync(at).isFile()) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(at)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(at).pipe(res);
}

const server = http.createServer((req, res) => (req.url === '/app' || req.url.startsWith('/app/') ? pass(req, res) : file(req, res)));

function stop() {
  server.close();
  server.closeAllConnections?.();
  if (!child) process.exit(0);
  child.stdin.end(); // the backend stops itself when its pipe closes
  const hard = setTimeout(() => child.kill(), 15000);
  child.on('exit', () => {
    clearTimeout(hard);
    process.exit(0);
  });
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);

startBackend().then(
  (b) => {
    backend = b;
    server.listen(PORT, '127.0.0.1', () => say({ event: 'serving', url: `http://127.0.0.1:${PORT}/` }));
  },
  (e) => {
    say({ event: 'error', message: String(e.message) });
    process.exit(3);
  },
);
