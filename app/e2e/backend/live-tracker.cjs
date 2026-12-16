// The Tracker page against the real search-loop backend: see README.md beside this file.
// The harness's made-up library: YouTube and Instagram, estimated sessions, a few topics. The ops are at /app/tracker
// (search-loop A-046), answered by counting; no model is asked.
// Usage: node live-tracker.cjs <folder for screenshots>
const BACK = process.env.BACKEND_URL ?? 'http://127.0.0.1:8765'; // the desktop stand-in serves the app and /app from one address
const { chromium } = require('playwright');
const S = process.argv[2] ?? '.';
const APP = process.env.APP_URL ?? 'http://localhost:4173/';
const API = process.env.API_URL ?? BACK + '/app/tracker';
const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
const num = (t) => Number(String(t).replace(/[^\d]/g, ''));
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  const errs = [], reqs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errs.push(m.text()));
  p.on('request', (r) => r.url().includes('/app/tracker/') && reqs.push({ op: new URL(r.url()).pathname.split('/').pop(), body: JSON.parse(r.postData() || '{}') }));
  // What the backend says, asked directly, to compare with what the page shows.
  const ask = (op, body) => p.evaluate(async ([u, o, bd]) => (await fetch(`${u}/${o}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(bd) })).json(), [API, op, body]);

  await p.goto(APP);
  await p.waitForTimeout(600);
  await p.locator('.sd-row', { hasText: 'Tracker' }).first().click();
  await p.waitForSelector('.sd-heatmap__day', { timeout: 10000 });
  await p.waitForTimeout(800);

  // 1. the stats for the last 12 months, as the backend counts them
  const first = reqs.find((r) => r.op === 'history_stats');
  ok(first && first.body.range === 'last_12_months', 'the stats are asked for the last 12 months (POST /app/tracker/history_stats)');
  const api = (await ask('history_stats', { range: 'last_12_months', filters: {} })).data;
  const shown = num(await p.locator('.sd-tile', { hasText: 'In this range' }).locator('.sd-tile__value').innerText());
  ok(shown === api.headline.total, `the total is the backend's (${shown})`);
  const from = await p.locator('.sd-source-in').allInnerTexts();
  ok(from.join('|') === api.sources_in.map((s) => s.label).join('|'), `the sources are named by the backend's labels (${from.join(', ')})`);
  ok(reqs.some((r) => r.op === 'history_trends'), 'the advanced stats are asked for (history_trends)');
  const topics = await p.locator('[data-section="bars"] .sd-bars__name').allInnerTexts();
  ok(topics.length > 0 && topics[0] === api.bars.topics.data[0].label, `the topics are the backend's themes (${topics.slice(0, 3).join(', ')}…)`);
  await p.screenshot({ path: `${S}/live-tracker.png` });

  // 2. a topic narrows the page: its theme id goes back as the filter
  let n = reqs.length;
  await p.locator('[data-section="bars"] .sd-bars__button').first().click();
  await p.waitForTimeout(1200);
  const byTopic = reqs.slice(n).find((r) => r.op === 'history_stats');
  ok(byTopic && byTopic.body.filters.theme_id === api.bars.topics.data[0].id, `a topic filters by its theme id (${byTopic && byTopic.body.filters.theme_id})`);
  const narrowed = num(await p.locator('.sd-tile', { hasText: 'In this range' }).locator('.sd-tile__value').innerText());
  ok(narrowed === api.bars.topics.data[0].count, `the total is then that topic's (${narrowed})`);
  await p.locator('.sd-chip').first().click();
  await p.waitForTimeout(1000);

  // 3. a source narrows to its platform
  n = reqs.length;
  await p.locator('.sd-source-in', { hasText: 'Instagram' }).click();
  await p.waitForTimeout(1200);
  const byPlatform = reqs.slice(n).find((r) => r.op === 'history_stats');
  ok(byPlatform && byPlatform.body.filters.platform === 'instagram', 'a source filters by its platform');
  await p.locator('.sd-source-in', { hasText: 'Instagram' }).click();
  await p.waitForTimeout(1000);

  // 4. a day: what was watched, in order, each opening what it was
  const busiest = api.headline.busiest_day.date;
  n = reqs.length;
  await p.locator(`.sd-heatmap__day[data-date="${busiest}"]`).click();
  await p.waitForSelector('.sd-day__item', { timeout: 5000 });
  const dayReq = reqs.slice(n).find((r) => r.op === 'history_day');
  ok(dayReq && dayReq.body.date === busiest, `a day is asked for (history_day ${busiest})`);
  const dayEnvelope = await ask('history_day', { date: busiest, range: 'last_12_months', filters: {} });
  const apiDay = dayEnvelope.data;
  ok((await p.locator('.sd-day__item').count()) === apiDay.items.length, `its items are listed (${apiDay.items.length})`);
  const href = await p.locator('.sd-day__name--link').first().getAttribute('href');
  ok(href === apiDay.items[0].url, 'an item opens what was watched (its url)');
  const zone = dayEnvelope.meta.timezone;
  const want = await p.evaluate(([at, tz]) => new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', timeZone: tz }), [apiDay.items[0].at, zone]);
  ok((await p.locator('.sd-day__time').first().innerText()) === want, `its time is in the person's own zone (${zone}: ${want})`);
  const foot = (await p.locator('.sd-day__foot').count()) ? await p.locator('.sd-day__foot').innerText() : '';
  ok(apiDay.private + apiDay.friends === 0 ? foot === '' : /counted but not shown/.test(foot), `private items and friends' posts as a count (${apiDay.private} private, ${apiDay.friends} friends)`);
  await p.screenshot({ path: `${S}/live-tracker-day.png` });
  await p.locator('.sd-day__close').click();

  // 5. a year from the range menu
  const year = api.years[1];
  n = reqs.length;
  await p.locator('.sd-picker').first().click();
  await p.getByRole('menuitemradio', { name: String(year) }).click();
  await p.waitForTimeout(1200);
  const byYear = reqs.slice(n).find((r) => r.op === 'history_stats');
  ok(byYear && byYear.body.range === String(year), `a year is asked for by its number (${year})`);
  const apiYear = (await ask('history_stats', { range: String(year), filters: {} })).data;
  ok(num(await p.locator('.sd-tile', { hasText: 'In this range' }).locator('.sd-tile__value').innerText()) === apiYear.headline.total, `that year's total (${apiYear.headline.total})`);

  // 6. the advanced section's own period
  n = reqs.length;
  await p.getByRole('button', { name: 'Last 3 months' }).click();
  await p.waitForTimeout(1000);
  const byPeriod = reqs.slice(n).find((r) => r.op === 'history_trends');
  ok(byPeriod && byPeriod.body.period === 'last_3_months', 'the trends are asked for their own period (last_3_months)');

  // 7. no entertainment notice on offer: nothing on the backend measures or sends it yet (A-013 F30)
  await p.getByRole('button', { name: 'Tracker options' }).click();
  await p.waitForTimeout(300);
  ok((await p.getByRole('menu', { name: 'Tracker options' }).innerText()).includes('Colour bar charts by'), 'the options open');
  ok(!(await p.getByRole('menu', { name: 'Tracker options' }).innerText()).includes('Entertainment notice'), 'the entertainment notice isn’t offered');
  await p.keyboard.press('Escape');

  ok(errs.length === 0, `no errors (${errs.join(' | ')})`);
  await b.close();
})();
