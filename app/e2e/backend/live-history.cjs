// The History page against the real search-loop backend: see README.md beside this file.
// The harness builds the made-up library's estimated sessions and writes digests on request with a made-up model,
// under a quota of three a day (harness_test.py › digest_step; MVP_DIGESTS=1, MVP_DIGESTS_A_DAY=3). Start it fresh:
// the quota is the harness's own day, and what earlier runs wrote stays.
// Usage: node live-history.cjs <folder for screenshots>
const { chromium } = require('playwright');
const S = process.argv[2] ?? '.';
const APP = process.env.APP_URL ?? 'http://localhost:4173/';
const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
  const errs = [], reqs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errs.push(m.text()));
  p.on('request', (r) => r.url().includes(':8765/app/history') && reqs.push(`${r.method()} ${new URL(r.url()).pathname}`));
  await p.goto(APP);
  await p.waitForTimeout(800);
  await p.locator('.sd-row', { hasText: 'History' }).first().click();
  await p.waitForSelector('.sd-wheel__item', { state: 'attached', timeout: 10000 });

  // 1. the sessions from the export, newest first, and today's quota read once
  ok(await p.locator('.sd-wheel__item').count() >= 10, `the imported sessions are listed (${await p.locator('.sd-wheel__item').count()})`);
  ok(reqs.includes('GET /app/history/digests'), 'today’s digests are read (GET /digests)');
  await p.waitForTimeout(800);
  ok(await p.locator('.sd-digest__fact').filter({ hasText: '~' }).count() === 1, 'its time is an estimate ("~")');
  ok((await p.locator('.sd-digest__fact--plain').innerText()) === 'Imported', 'an imported session says so, as a chip in its facts (A-013 F25)');

  // The wheel moves on with the arrow keys, from the session in focus.
  const next = async () => {
    await p.locator('.sd-wheel__item[aria-current="true"]').focus();
    await p.keyboard.press('ArrowDown');
    await p.waitForTimeout(1200);
  };
  // A digest written before (an earlier run) is read and shown, and costs nothing.
  if (await p.locator('.sd-digest__section h3').count()) {
    ok(await p.locator('.sd-digest__quota').count() === 0, 'a session with a digest kept shows it, with no button');
    while (await p.locator('.sd-digest__section h3').count()) await next();
  }

  // 2. a session with no digest: "Write a digest", and how many are left today
  const ask = p.getByRole('button', { name: 'Write a digest' });
  await ask.waitFor({ timeout: 5000 });
  const left = await p.locator('.sd-digest__quota').innerText();
  ok(/^\d of 3 left today$/.test(left), `how many are left today (${left})`);
  await p.screenshot({ path: `${S}/live-history-ask.png` });
  const n = Number(left[0]);
  const before = reqs.length;
  await ask.click();
  await p.waitForSelector('text=Writing the digest of this session…', { timeout: 3000 });
  ok(true, '"Writing the digest of this session…" while it’s written');
  await p.screenshot({ path: `${S}/live-history-writing.png` });
  await p.waitForSelector('.sd-digest__section h3', { timeout: 15000 });
  const heads = await p.locator('.sd-digest__heading').allInnerTexts();
  ok(heads.join('|').startsWith('What it was about|What stood out|So what'), `the digest's three headings (${heads.join(' | ')})`);
  ok(await p.locator('.sd-digest__cite--link').count() >= 1, 'a title it names opens what was watched');
  ok(reqs.slice(before).some((r) => /^POST \/app\/history\/sessions\/[^/]+\/digest$/.test(r)), 'asked for with POST …/digest');
  ok(reqs.slice(before).filter((r) => /^GET \/app\/history\/sessions\/[^/]+\/digest$/.test(r)).length === 0, 'the digest came as an event, not by asking again');
  ok(await p.locator('.sd-digest__quota').count() === 0, 'a written digest shows no quota');
  await p.screenshot({ path: `${S}/live-history-digest.png` });

  // 3. the next session: one fewer left; use them up, then none left
  await next();
  await p.getByRole('button', { name: 'Write a digest' }).waitFor({ timeout: 5000 });
  ok((await p.locator('.sd-digest__quota').innerText()).startsWith(`${n - 1} of 3`), `one fewer left (${await p.locator('.sd-digest__quota').innerText()})`);
  for (let k = n - 1; k > 0; k--) {
    await p.getByRole('button', { name: 'Write a digest' }).click();
    await p.waitForSelector('.sd-digest__section h3', { timeout: 15000 });
    await next();
    await p.getByRole('button', { name: /Write a digest|Try again/ }).waitFor({ timeout: 5000 });
  }
  ok(await p.locator('.sd-digest__quota').innerText() === 'None left today', 'none left today');
  ok(await p.getByRole('button', { name: 'Write a digest' }).isDisabled(), '"Write a digest" waits for tomorrow');
  await p.screenshot({ path: `${S}/live-history-none-left.png` });

  console.log('errors', JSON.stringify(errs));
  await b.close();
})();
