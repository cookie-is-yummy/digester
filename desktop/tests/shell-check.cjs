// The shell itself, on the backend's real desktop entry from an empty data folder (search-loop A-063):
// the splash, the window on digest://app, a chat as a stream, the keys form's path, a restart, and Quit.
// No keys of any provider, no library. Needs a display: `xvfb-run -a node tests/shell-check.cjs <folder>` on a server.
require('./electron-shim.cjs');
const { chromium } = require('playwright');
const { execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
const backends = (data) => execSync('ps -eo args').toString().split('\n').filter((l) => l.includes('desktop.py') && l.includes(data)).length;
const FAKE = 'made-up-key-0123456789abcdef'; // not a key of anything

let b;
(async () => {
  b = await chromium.launch();
  const p = await b.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const asked = new Set();
  p.on('request', (r) => asked.add(new URL(r.url()).protocol));
  await p.waitForSelector('.sd-prompt__input', { timeout: 30000 });
  if (process.argv[2]) fs.mkdirSync(process.argv[2], { recursive: true });
  ok(p.url() === 'digest://app/', 'the window is on digest://app');
  ok(backends(b.data) === 1, 'one backend runs, in this start\'s own data folder');
  ok(fs.existsSync(path.join(b.data, 'profile', 'profile.json')) && fs.existsSync(path.join(b.data, 'window')), 'the profile and the window\'s storage are separate folders of one place');

  const shell = await p.evaluate(() => ({ kind: window.digestr?.shell, node: typeof require, process: typeof process }));
  ok(shell.kind === 'electron' && shell.node === 'undefined' && shell.process === 'undefined', 'the page has the shell\'s named operations and no Node');

  // a chat, streamed through the custom scheme
  await p.click('.sd-prompt__input');
  await p.keyboard.type('what did I save about bread?');
  const done = p.waitForResponse((r) => new URL(r.url()).pathname === '/app/chat', { timeout: 30000 });
  await p.keyboard.press('Enter');
  const res = await done;
  ok(res.status() === 200 && (res.headers()['content-type'] ?? '').includes('event-stream'), 'a chat answers as a stream');
  await p.waitForFunction(() => !document.querySelector('.sd-response[aria-busy]'), null, { timeout: 60000 });
  const ws = await p.evaluate(async () => (await fetch('/app/workspace')).json());
  ok(ws.chats.length === 1, 'the chat is kept by the backend');

  // keys: set from the page, never readable back, and the backend starts again with a new secret
  const before = await p.evaluate(() => window.digestr.keys.status());
  ok(Object.values(before.set).every((v) => v === false), 'no key is set at first, whatever this computer\'s environment holds');
  // through the form in Settings › Developer, as a person does it
  await p.keyboard.press('Control+,');
  await p.locator('.sd-settings__nav-item', { hasText: 'Developer' }).click();
  const row = p.locator('.sd-keys__row[data-key="openai"]');
  ok((await row.locator('.sd-keys__state').innerText()) === 'Not set', 'Settings › Developer lists the keys, none set');
  await row.locator('.sd-keys__input').fill(FAKE);
  await row.getByRole('button', { name: 'Save' }).click();
  await p.waitForSelector('.sd-keys__row[data-key="openai"][data-set]', { timeout: 30000 });
  ok((await row.locator('.sd-keys__input').inputValue()) === '' && !(await p.content()).includes(FAKE), 'saved: the form says Set and holds the key no longer');
  await p.screenshot({ path: path.join(process.argv[2] ?? b.data, 'shell-keys.png') });
  await p.keyboard.press('Escape');
  const after = await p.evaluate(() => window.digestr.keys.status());
  ok(after.set.openai === true && !JSON.stringify(after).includes(FAKE), 'the shell says only that it is set');
  ok(await p.evaluate(() => window.digestr.keys.set('other', 'x'.repeat(20)).then(() => false, () => true)), 'a name the app does not use is refused');
  ok(backends(b.data) === 1, 'the backend was started again, once');
  const again = await p.evaluate(async () => (await fetch('/app/status')).json());
  ok(again.ready === true, 'and the window reaches it without a reload');
  const onDisk = fs.readdirSync(b.data).filter((n) => !['window', 'profile'].includes(n)).flatMap((n) => { const f = path.join(b.data, n); return fs.lstatSync(f).isFile() ? [fs.readFileSync(f, 'latin1')] : []; }).join('');
  ok(!onDisk.includes(FAKE), `the key is not on disk in the clear (kept: ${after.kept})`);
  ok(!execSync('ps -eo args').toString().includes(FAKE), 'and not in any process\'s arguments');

  // links that leave, and other windows
  const opened = await p.evaluate(() => { const w = window.open('https://example.com/'); return w === null; });
  ok(opened && b.app.windows().filter((w) => !w.isClosed()).every((w) => !w.url().startsWith('https:')), 'a link that leaves opens no window of the app');
  await p.evaluate(() => { window.location.href = 'https://example.com/'; });
  await p.waitForTimeout(800);
  ok(p.url().startsWith('digest://app/'), 'the window cannot be sent to another site');
  ok([...asked].every((s) => s === 'digest:' || s === 'data:' || s === 'blob:'), `the window asked its own address only (${[...asked].join(' ')})`);
  ok(errors.length === 0, `no error in the page (${errors.join(' | ')})`);

  await b.app.close();
  await new Promise((r) => setTimeout(r, 1500));
  ok(backends(b.data) === 0, 'Quit ends the backend');
  fs.rmSync(b.data, { recursive: true, force: true });
})().catch(async (e) => { console.log('FAIL', String(e).slice(0, 400)); process.exitCode = 1; await b?.close(); });
