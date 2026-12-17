// The desktop build against the backend's real desktop entry, through the stand-in shell (search-loop A-063):
// a first run in an empty profile folder, no stand-in records, nothing asked of any address but the page's own,
// a chat that is still there after the whole thing is stopped and started again, and a backend that ends with
// its shell. No keys and no library: what an answer says is not looked at here (the other checks do that).
//   node --require ./e2e/backend/offline.cjs e2e/desktop/live-desktop.cjs <folder for the profile and screenshots>
const { chromium } = require('playwright');
const { spawn, execSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const OUT = path.resolve(process.argv[2] ?? 'desktop-check');
const PROFILE = path.join(OUT, 'a profile'); // a space, as in "Application Support"
const PORT = Number(process.env.DESKTOP_PORT ?? 4174);
const APP = `http://127.0.0.1:${PORT}/`;
const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
const backends = () => execSync('ps -eo args').toString().split('\n').filter((l) => l.includes('desktop.py') && l.includes(PROFILE)).length;

function shell() {
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (/_API_KEY$/.test(k) || k.startsWith('MVP_')) delete env[k];
  const child = spawn('node', [path.join(__dirname, 'shell.cjs'), '--profile', PROFILE, '--port', String(PORT)], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let err = '';
  child.stderr.on('data', (c) => (err += c));
  const serving = new Promise((resolve, reject) => {
    child.stdout.on('data', (c) => String(c).includes('"serving"') && resolve());
    child.on('exit', (code) => reject(new Error(`the shell ended (${code}): ${err.slice(-400)}`)));
  });
  const stop = () => new Promise((resolve) => { child.on('exit', resolve); child.kill('SIGTERM'); });
  return { serving, stop, err: () => err };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });

  // a build that lacks a store's address is never drawn: it says what is missing, and asks the backend nothing
  const APPDIR = path.join(__dirname, '..', '..');
  execSync('npx vite build --mode desktop --outDir dist-desktop-fault', { cwd: APPDIR, env: { ...process.env, VITE_SEARCH_URL: '', VITE_CHAT_URL: 'http://127.0.0.1:8765/app/chat' }, stdio: 'ignore' });
  const bad = spawn('node', [path.join(__dirname, 'shell.cjs'), '--port', String(PORT), '--dist', 'dist-desktop-fault'], { env: { ...process.env, SHELL_ATTACH_PORT: '9', SHELL_ATTACH_SECRET: 'x' }, stdio: ['ignore', 'pipe', 'ignore'] });
  await new Promise((resolve) => bad.stdout.on('data', (c) => String(c).includes('"serving"') && resolve()));
  {
    const b0 = await chromium.launch();
    const p0 = await b0.newPage();
    const calls = [];
    p0.on('request', (r) => new URL(r.url()).pathname.startsWith('/app/') && calls.push(r.url()));
    await p0.goto(APP);
    await p0.waitForSelector('.sd-start[data-start="incomplete"]', { timeout: 15000 }).catch(() => {});
    const said = await p0.locator('.sd-start').innerText().catch(() => '');
    ok(said.includes('VITE_SEARCH_URL is not set') && said.includes('VITE_CHAT_URL must be a path under /app'), 'a build with an address missing says which, and is not drawn');
    ok(await p0.locator('.sd-prompt__input').count() === 0 && calls.length === 0, 'and shows no stand-in app and asks the backend nothing');
    await b0.close();
  }
  await new Promise((resolve) => { bad.on('exit', resolve); bad.kill('SIGTERM'); });
  fs.rmSync(path.join(APPDIR, 'dist-desktop-fault'), { recursive: true, force: true });
  ok(!fs.existsSync(PROFILE), 'the profile folder does not exist yet');
  let sh = shell();
  await sh.serving;
  ok(backends() === 1, 'the shell started one backend');

  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
  const asked = [];
  const leaked = [];
  p.on('request', (r) => {
    const u = new URL(r.url());
    if (u.protocol.startsWith('http')) asked.push(u.origin);
    if (Object.keys(r.headers()).some((h) => h.includes('digestr'))) leaked.push(r.url());
  });
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));

  await p.goto(APP);
  await p.waitForSelector('.sd-prompt__input', { timeout: 30000 });
  ok(await p.locator('.sd-start').count() === 0, 'the start-up screen gave way to the app');
  await p.waitForTimeout(1500);
  const ws = await p.evaluate(async () => (await fetch('/app/workspace')).json());
  ok(ws.projects.length === 0 && ws.chats.length === 0, 'a first run has no projects and no chats: nothing is made up');
  const built = fs.readdirSync(path.join(__dirname, '..', '..', 'dist-desktop')).sort().join(',');
  ok(built === 'assets,index.html', 'the desktop build holds the app only, not the preview pages');
  const settings = await p.evaluate(async () => (await fetch('/app/settings')).json());
  ok(settings.web && settings.web.open === false, 'web search is off until the person allows it');
  await p.screenshot({ path: path.join(OUT, 'desktop-first-run.png') });

  // a message: the answer comes back as a stream through the shell, and the chat is kept by the backend
  await p.click('.sd-prompt__input');
  await p.keyboard.type('what did I save about bread?');
  const done = p.waitForResponse((r) => new URL(r.url()).pathname === '/app/chat', { timeout: 30000 });
  await p.keyboard.press('Enter');
  const res = await done;
  ok(res.status() === 200 && (res.headers()['content-type'] ?? '').includes('event-stream'), 'a chat answers as a stream through the shell');
  await p.waitForFunction(() => !document.querySelector('.sd-response[aria-busy]'), null, { timeout: 60000 });
  await p.waitForTimeout(1500);
  const after = await p.evaluate(async () => (await fetch('/app/workspace')).json());
  ok(after.chats.length === 1, 'the chat is kept by the backend');
  await p.screenshot({ path: path.join(OUT, 'desktop-first-chat.png') });

  ok(new Set(asked).size === 1 && asked[0] === new URL(APP).origin, `the page asked its own address only (${[...new Set(asked)].join(' ')})`);
  ok(leaked.length === 0, 'no request of the page carries the launch secret');
  const direct = await p.evaluate(async () => { try { return (await fetch('http://127.0.0.1:8765/app/status')).status; } catch { return 'none'; } });
  ok(direct === 'none', 'nothing listens on the browser build\'s port');

  // the shell stops: the backend ends with it
  await sh.stop();
  await new Promise((r) => setTimeout(r, 500));
  ok(backends() === 0, 'the backend ended when its shell stopped');
  ok(!sh.err().includes('Traceback'), 'and ended without a fault');
  ok(fs.readdirSync(PROFILE).sort().join(',') === 'accounting,derived,inbox,profile.json,state', 'everything it wrote is in the profile folder');

  // started again on the same profile: the chat is still there
  sh = shell();
  await sh.serving;
  await p.goto(APP);
  await p.waitForSelector('.sd-prompt__input', { timeout: 30000 });
  await p.waitForTimeout(1500);
  const again = await p.evaluate(async () => (await fetch('/app/workspace')).json());
  ok(again.chats.length === 1 && again.chats[0].id === after.chats[0].id, 'after a restart the same chat is there');
  ok(await p.getByText(after.chats[0].title ?? after.chats[0].name ?? '\u0000', { exact: false }).count() > 0, 'and the sidebar shows it');
  ok(errors.length === 0, `no error in the page (${errors.join(' | ')})`);
  await b.close();
  await sh.stop();
  ok(backends() === 0, 'nothing is left running');
})().catch((e) => { console.log('FAIL', String(e)); process.exitCode = 1; });
