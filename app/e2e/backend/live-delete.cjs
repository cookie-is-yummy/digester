// Delete by date (search-loop A-054; mvp103), against the real backend with MVP_HISTORY_DELETE=1 and the app built
// with VITE_HISTORY_DELETE=1. Run it LAST: it removes part of the harness's made-up library.
const BACK = process.env.BACKEND_URL ?? 'http://127.0.0.1:8765'; // the desktop stand-in serves the app and /app from one address
const { chromium } = require('playwright');
const APP = process.env.APP_URL ?? 'http://localhost:4173/';
const API = BACK + '/app';
const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
  const sent = [];
  p.on('request', (r) => /\/app\/history\/delete/.test(r.url()) && sent.push({ path: new URL(r.url()).pathname, body: JSON.parse(r.postData() || '{}') }));
  await p.goto(APP);
  await p.waitForTimeout(800);
  const all = () => p.evaluate(async ([api]) => {
    const out = [];
    let cursor = null;
    for (let k = 0; k < 30; k++) {
      const page = await (await fetch(`${api}/history/sessions?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`)).json();
      out.push(...page.sessions.map((s) => s.startedAt));
      cursor = page.next;
      if (!cursor) break;
    }
    return out;
  }, [API]);
  const before = await all();
  // the oldest session's day, with a day each side (the person's own time zone may put it on either)
  const oldest = new Date(before[before.length - 1]);
  const day = (d, plus) => new Date(d.getTime() + plus * 86400000).toISOString().slice(0, 10);
  const from = day(oldest, -1), to = day(oldest, 1);
  const within = (list) => list.filter((s) => s.slice(0, 10) >= from && s.slice(0, 10) <= to).length;
  ok(before.length >= 10 && within(before) >= 1, `sessions before: ${before.length}, of which ${within(before)} in the days to delete`);

  // 1. Settings › Privacy and data offers it; the count comes first and changes nothing
  await p.keyboard.press('Control+,');
  await p.locator('.sd-settings__nav-item', { hasText: 'Privacy' }).click();
  await p.locator('.sd-settings__row', { hasText: 'Delete history by date' }).getByRole('button', { name: 'Choose days' }).click();
  await p.locator('#sd-delete-from').fill(from);
  await p.locator('#sd-delete-to').fill(to);
  ok(await p.getByRole('button', { name: 'Delete for good' }).count() === 0, 'no delete before a count');
  await p.getByRole('button', { name: 'Count', exact: true }).click();
  await p.waitForSelector('[data-delete-count]', { timeout: 10000 });
  const said = await p.locator('[data-delete-count]').innerText();
  ok(/^\d[\d,]* items? would go, with \d/.test(said), `the count, in numbers only (${said.split('.')[0]})`);
  ok(/gone for good/.test(await p.locator('[data-delete-warning]').innerText()), 'the warning says what comes back and what does not');
  ok(sent.length === 1 && sent[0].path === '/app/history/delete-count' && (await all()).length === before.length, 'only the count was asked; nothing changed');

  // 2. the delete carries the count shown; the sessions of those days are gone and the rest stay
  await p.getByRole('button', { name: 'Delete for good' }).click();
  await p.locator('.sd-toast', { hasText: 'Deleted' }).waitFor({ timeout: 20000 });
  const del = sent.find((s) => s.path === '/app/history/delete');
  ok(del && Number.isInteger(del.body.count.items) && del.body.from === from && del.body.to === to, 'the delete names the days and the count shown');
  const after = await all();
  ok(within(after) === 0 && after.length < before.length && after.length >= 1, `sessions after: ${after.length}, none in those days`);

  // 3. the same days again hold nothing
  await p.keyboard.press('Control+,');
  await p.locator('.sd-settings__nav-item', { hasText: 'Privacy' }).click();
  await p.locator('.sd-settings__row', { hasText: 'Delete history by date' }).getByRole('button', { name: 'Choose days' }).click();
  await p.locator('#sd-delete-from').fill(from);
  await p.locator('#sd-delete-to').fill(to);
  await p.getByRole('button', { name: 'Count', exact: true }).click();
  await p.waitForSelector('[data-delete-count]', { timeout: 10000 });
  ok(/Nothing you kept/.test(await p.locator('[data-delete-count]').innerText()), 'counted again, those days hold nothing');
  ok(await p.getByRole('button', { name: 'Delete for good' }).count() === 0, 'and there is nothing to delete');

  // 4. the library that is left still answers: a chat turn searches it
  const bad = [];
  p.on('response', (r) => r.status() >= 500 && bad.push(`${r.status()} ${new URL(r.url()).pathname}`));
  await p.keyboard.press('Escape');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(400);
  await p.locator('.sd-row', { hasText: 'New' }).first().click();
  await p.waitForTimeout(600);
  await p.click('.sd-prompt__input');
  await p.keyboard.type('any watercolor ideas in my saves?');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(400);
  await p.waitForFunction(() => !document.querySelector('.sd-response[aria-busy]'), null, { timeout: 60000 });
  await p.waitForTimeout(500);
  const answered = await p.locator('.sd-response').first().innerText().catch(() => '');
  ok(answered.trim().length > 20 && bad.length === 0, `a chat over what is left answers (${answered.trim().length} characters${bad.length ? `, ${bad.join(' ')}` : ''})`);
  await b.close();
})();
