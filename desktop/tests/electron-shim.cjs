// Preload for the app's live checks (node --require ../desktop/tests/electron-shim.cjs e2e/backend/live-x.cjs):
// the same checks, on the real Electron window instead of a browser tab (search-loop A-063).
//   - `chromium.launch()` starts the shell; `newPage()` is its window on digest://app.
//   - The window may reach this computer only, as in offline.cjs.
//   - A check's own requests from Node (fetch of BACKEND_URL) cannot use a custom scheme: they go to the
//     stand-in relay named in SHIM_RELAY, which passes them to the same backend.
// Needs a display (xvfb-run on a server). SHIM_NO_SANDBOX=1 only where Chromium's sandbox cannot run (root in a container).
const pw = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const DESKTOP = path.resolve(__dirname, '..');
const RELAY = process.env.SHIM_RELAY;
const APP_ORIGIN = 'digest://app';

if (RELAY) {
  const real = globalThis.fetch;
  globalThis.fetch = (input, init = {}) => {
    if (typeof input !== 'string' || !input.startsWith(`${APP_ORIGIN}/`)) return real(input, init);
    const headers = new Headers(init.headers);
    headers.delete('origin'); // the relay names the app's origin itself
    return real(RELAY + input.slice(APP_ORIGIN.length), { ...init, headers });
  };
}

pw.chromium.launch = async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'digestr-shell-'));
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/_API_KEY$/.test(k) && !k.startsWith('MVP_')));
  const app = await pw._electron.launch({
    executablePath: require(path.join(DESKTOP, 'node_modules', 'electron')),
    args: [...(process.env.SHIM_NO_SANDBOX === '1' ? ['--no-sandbox'] : []), '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1', DESKTOP],
    env: { ...env, DIGESTR_DATA: data },
  });
  const window = async () => {
    for (let i = 0; i < 300; i++) {
      const found = app.windows().find((w) => w.url().startsWith(`${APP_ORIGIN}/`));
      if (found) return found;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error('the app window did not open');
  };
  return {
    app,
    data,
    newPage: async (options = {}) => {
      const page = await window();
      const size = options.viewport ?? { width: 1440, height: 950 };
      await app.evaluate(({ BrowserWindow }, s) => BrowserWindow.getAllWindows().forEach((w) => w.getTitle() !== '' && w.setContentSize(s.width, s.height)), size);
      await page.waitForLoadState('domcontentloaded');
      if (RELAY) {
        // a check that reads a reply on its way through (route.fetch) asks from Node: that goes by the relay too
        const route = page.route.bind(page);
        const unroute = page.unroute.bind(page);
        // a pattern written as a glob is matched as http by Playwright: on digest:// it is given as the same pattern, as a regex
        const globs = new Map();
        const pattern = (match) => {
          if (typeof match !== 'string') return match;
          if (!globs.has(match)) globs.set(match, new RegExp(`^${match.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*')}$`));
          return globs.get(match);
        };
        page.unroute = (match, ...rest) => unroute(pattern(match), ...rest);
        page.route = (match, handle, ...rest) =>
          route(
            pattern(match),
            (r, ...more) => {
              const fetch = r.fetch.bind(r);
              r.fetch = (options = {}) => {
                const url = options.url ?? r.request().url();
                if (!url.startsWith(`${APP_ORIGIN}/`)) return fetch(options);
                const headers = { ...(options.headers ?? r.request().headers()) };
                delete headers.origin;
                delete headers.referer;
                return fetch({ ...options, url: RELAY + url.slice(APP_ORIGIN.length), headers });
              };
              return handle(r, ...more);
            },
            ...rest,
          );
      }
      return page;
    },
    close: async () => {
      await app.close().catch(() => {});
      fs.rmSync(data, { recursive: true, force: true });
    },
  };
};
