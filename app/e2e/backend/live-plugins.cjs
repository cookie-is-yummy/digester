// The source plugins and their imports against the real search-loop backend: see README.md beside this file.
// The harness's import job is made up (harness_test.py › fake_refresher): its stages move over about ten seconds, a
// file whose name holds "takeout" is YouTube's, and one whose name holds "refuse" is not an export.
// Usage: node live-plugins.cjs <folder for screenshots>
const BACK = process.env.BACKEND_URL ?? 'http://127.0.0.1:8765'; // the desktop stand-in serves the app and /app from one address
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const S = process.argv[2] ?? '.';
const APP = process.env.APP_URL ?? 'http://localhost:4173/';
const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
(async () => {
  const file = (name) => {
    const f = path.join(S, name);
    fs.writeFileSync(f, 'PK-synthetic-export');
    return f;
  };
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
  const errs = [], reqs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errs.push(m.text()));
  p.on('request', (r) => r.url().startsWith(BACK + '/app') && reqs.push(`${r.method()} ${new URL(r.url()).pathname}`));
  await p.goto(APP);
  await p.waitForTimeout(800);

  // 1. the two sources, and the "users" category icon
  await p.locator('.sd-row', { hasText: 'Plugins' }).first().click();
  await p.waitForTimeout(1500);
  ok(await p.getByRole('button', { name: 'Open YouTube' }).count() > 0 && await p.getByRole('button', { name: 'Open Instagram' }).count() > 0, 'YouTube and Instagram are listed');
  const social = p.locator('.sd-plugin-category', { hasText: 'Social media' }).first();
  ok(await social.locator('circle[r="3.3"]').count() === 1, 'Social media has its own icon, not the tag');

  // 2. a source's page: nothing to sign in to or out of; Disable (the service) in the header; how to get the file
  await p.getByRole('button', { name: 'Open YouTube' }).first().click();
  await p.waitForSelector('.sd-plugin-steps', { timeout: 10000 });
  ok(await p.getByRole('button', { name: 'More for YouTube' }).count() === 1, 'the header’s "…" offers Disable (A-013 F21)');
  ok(await p.getByRole('button', { name: /Connection options/ }).count() === 0, 'no Reconnect or Disconnect (and no history switch: the server sends none yet, P-B7)');
  ok(await p.getByRole('button', { name: 'Connect', exact: true }).count() === 0, 'no Connect');
  ok(await p.getByRole('button', { name: 'How to get your file' }).count() === 1, 'the Takeout guide is under the steps');
  if ((await p.getByRole('button', { name: 'How to get your file' }).getAttribute('aria-expanded')) === 'false') await p.getByRole('button', { name: 'How to get your file' }).click();
  await p.waitForTimeout(300);
  ok(await p.locator('a[href="https://takeout.google.com/"]').count() >= 1, 'its link to Google Takeout');
  await p.screenshot({ path: `${S}/live-plugins-guide.png` });

  // 3. send a Takeout: the job and its stages, moving, on the page
  const before = reqs.length;
  const chooser = p.waitForEvent('filechooser');
  await p.getByRole('button', { name: /Send (a new|your) export|Add another import/ }).click();
  await (await chooser).setFiles(file('takeout-live.zip'));
  await p.waitForSelector('.sd-import', { timeout: 5000 });
  ok(reqs.slice(before).some((r) => r === 'POST /app/imports'), 'the file went to POST /app/imports');
  await p.waitForSelector('.sd-import-now', { timeout: 8000 });
  ok(await p.getByText('Bringing in your export').count() + await p.getByText('Your export is in').count() === 1, 'the job is on the page');
  ok(/^\d\/9$/.test(await p.locator('.sd-import-now__count').first().innerText()), 'one line says which step it is on, of nine ("n/9")');
  await p.locator('.sd-import').first().getByRole('button', { name: 'Show all steps' }).click();
  await p.waitForFunction(() => document.querySelector('.sd-import')?.querySelectorAll('.sd-import-stage').length === 9, null, { timeout: 15000 }).catch(() => {});
  ok(await p.locator('.sd-import').first().locator('.sd-import-stage').count() === 9, 'all nine stages listed, in order');
  ok(await p.getByRole('button', { name: /Send a new export|Add another import/ }).isDisabled(), 'another file waits until this one is in');
  await p.waitForFunction(() => [...document.querySelectorAll('.sd-import-stage__meta')].some((m) => / of \d/.test(m.textContent)), null, { timeout: 15000 });
  ok(true, 'a counted stage says how far it is ("n of m")');
  await p.screenshot({ path: `${S}/live-plugins-running.png` });
  ok(await p.getByText('Reading your export', { exact: true }).count() === 0, 'the server’s own "Reading your export" step gives way to the card');
  await p.locator('.sd-import').first().locator('.sd-plugin-step__title', { hasText: /^Brought in on/ }).waitFor({ timeout: 25000 });
  { const t = await p.locator('.sd-import').first().locator('.sd-plugin-step__text').innerText(); ok(t === '3 new items. One step didn’t run.', `done: its new items, and that a step didn’t run (${t})`); }
  const polls = reqs.slice(before).filter((r) => r === 'GET /app/imports').length;
  ok(polls <= 4, `the job's moves came as events, not by asking (${polls} reads of the list)`);
  // A job watched while it ran keeps its steps open; one opened later has them folded.
  { const show = p.locator('.sd-import').first().getByRole('button', { name: 'Show the steps' }); if (await show.count()) await show.click(); }
  await p.waitForTimeout(400);
  ok(await p.locator('.sd-import').first().getByText(/^Skipped: .*Anthropic/).count() === 1, 'a skipped stage says why');
  await p.screenshot({ path: `${S}/live-plugins-done.png` });

  // 4. back in view: the page is read again
  const n = reqs.filter((r) => r === 'GET /app/plugins/youtube').length;
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await p.waitForTimeout(800);
  ok(reqs.filter((r) => r === 'GET /app/plugins/youtube').length > n, 'its page is read again when the window comes back');

  // 5. a file that isn't an export, from Instagram's page: why, and "Send it again"
  await p.getByRole('button', { name: 'Plugins' }).first().click();
  await p.waitForTimeout(600);
  await p.getByRole('button', { name: 'Open Instagram' }).first().click();
  await p.waitForSelector('.sd-plugin-steps', { timeout: 10000 });
  const chooser2 = p.waitForEvent('filechooser');
  await p.getByRole('button', { name: /Send (a new|your) export|Add another import/ }).click();
  await (await chooser2).setFiles(file('refuse-me.zip'));
  await p.waitForSelector('text=This export wasn’t brought in', { timeout: 15000 });
  { const t = await p.locator('.sd-import').first().locator('.sd-plugin-step__text').innerText(); ok(t === 'The file was not an export this can read.', `the reason, in the server’s words, once (${t})`); }
  ok(await p.getByText('The file was not an export this can read.', { exact: true }).count() === 1, 'said once: the connection’s note gives way to the card');
  ok(await p.locator('.sd-import').first().getByRole('button', { name: 'Send it again' }).count() === 1, '"Send it again"');
  await p.screenshot({ path: `${S}/live-plugins-refused.png` });

  // 6. disabling a source (the service) from the list: until the server allows it (P-B7), its reason in a toast
  await p.getByRole('button', { name: 'Plugins' }).first().click();
  await p.waitForTimeout(800);
  if (!(await p.getByRole('button', { name: 'More for YouTube' }).count())) await p.getByRole('button', { name: /^Show all: Your plugins/ }).click();
  await p.getByRole('button', { name: 'More for YouTube' }).first().click();
  await p.getByRole('menuitem', { name: 'Disable' }).click();
  await p.waitForTimeout(1200);
  { const toast = await p.locator('.sd-toast').allInnerTexts(); ok(toast.some((t) => t.startsWith('Couldn’t change that plugin:') && t.length > 40), `the 422's words in a toast (${toast.join(' | ').slice(0, 140)})`); }

  console.log('errors', JSON.stringify(errs));
  await b.close();
})();
