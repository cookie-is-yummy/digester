// Self-scroll against the real search-loop backend (fake model, made-up library): see README.md beside this file.
const BACK = process.env.BACKEND_URL ?? 'http://127.0.0.1:8765'; // the desktop stand-in serves the app and /app from one address
const { chromium } = require('playwright');
const S = process.argv[2] ?? '.';
const APP = process.env.APP_URL ?? 'http://localhost:4173/';
const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
const results = (p) => p.waitForSelector('.sd-embed', { timeout: 60000 });
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
  const errs = [], reqs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource|Permissions policy|ErrorUtils/.test(m.text()) /* the players' own */ && errs.push(m.text()));
  p.on('request', (r) => r.url().startsWith(BACK + '/app') && reqs.push(`${r.method()} ${new URL(r.url()).pathname}${new URL(r.url()).search} ${r.postData() ?? ''}`.slice(0, 260)));
  const posts = () => reqs.filter((r) => r.startsWith('POST /app/feed-search'));
  await p.goto(APP);
  await p.waitForTimeout(800);

  // 1. a scroll session from the New page: sent with its session and search ids
  await p.locator('.sd-row', { hasText: 'New' }).first().click();
  await p.waitForTimeout(600);
  await p.getByRole('radio', { name: 'Scroll session', exact: true }).click();
  await p.click('.sd-prompt__input');
  await p.keyboard.type('cooking videos');
  await p.keyboard.press('Enter');
  await results(p);
  await p.waitForTimeout(2600); // the summary's hold, then the results
  const first = posts()[0] ?? '';
  ok(/"sessionId":"scroll_/.test(first) && /"searchId":"q_/.test(first), `session and search ids sent: ${first.slice(0, 140)}`);
  ok(await p.locator('.sd-embed').count() >= 1, 'cards drawn');
  ok((await p.locator('.sd-embed__creator').allInnerTexts()).some((t) => t.includes('Wet Paper')), 'the creator drawn on a video card');
  const count = await p.locator('.sd-feed-query').innerText();
  ok(/\d+\+ results/.test(count), `the count says more may come: ${count.replace(/\s+/g, ' ')}`);
  await p.screenshot({ path: `${S}/live2-feed.png` });

  // 2. a thumb on the first card, sent under the backend's item id
  await p.getByRole('button', { name: 'Good suggestion' }).first().click();
  await p.waitForTimeout(800);
  ok(reqs.some((r) => r.startsWith('POST /app/suggestion-feedback') && r.includes('"itemId":"web-')), 'card rating sent with the item id');

  // 3. near the end, the next page is asked for
  for (let i = 0; i < 8; i++) {
    await p.mouse.move(720, 500);
    await p.mouse.wheel(0, 900);
    await p.waitForTimeout(500);
  }
  await p.waitForTimeout(3000);
  ok(posts().some((r) => r.includes('"more":true')), 'the next page asked for near the end');
  await p.screenshot({ path: `${S}/live2-end.png` });

  // 4. reopened after a reload: read from the server, not searched again, thumb kept
  const sent = posts().length;
  await p.reload();
  await p.waitForTimeout(1200);
  await p.locator('.sd-row', { hasText: 'cooking videos' }).first().click();
  await results(p);
  await p.waitForTimeout(2600);
  ok(reqs.some((r) => r.startsWith('GET /app/feed-search?sessionId=scroll_')), 'the kept session read');
  ok(posts().length === sent, 'not searched again');
  ok(await p.getByRole('button', { name: 'Good suggestion' }).first().getAttribute('aria-pressed') === 'true', 'the thumb kept');
  await p.screenshot({ path: `${S}/live2-reopened.png` });

  // 5. a slow search, left and reopened while it runs
  await p.locator('.sd-row', { hasText: 'New' }).first().click();
  await p.waitForTimeout(600);
  await p.getByRole('radio', { name: 'Scroll session', exact: true }).click();
  await p.click('.sd-prompt__input');
  await p.keyboard.type('slow watercolor lessons');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(1500);
  await p.locator('.sd-row', { hasText: 'New' }).first().click();
  await p.waitForTimeout(600);
  const sent2 = posts().length;
  await p.locator('.sd-row', { hasText: 'slow watercolor' }).first().click();
  await p.waitForTimeout(1500);
  ok(await p.locator('.sd-feed-query[data-busy]').count() === 1, 'reopened while running: shown as under way');
  await p.screenshot({ path: `${S}/live2-running.png` });
  await results(p);
  ok(posts().length === sent2, 'its result arrives with no new search');
  await p.waitForTimeout(2600);
  await p.screenshot({ path: `${S}/live2-running-done.png` });

  console.log('errors', JSON.stringify(errs));
  console.log(reqs.filter((r) => r.includes('feed-search') || r.includes('suggestion')).join('\n'));
  await b.close();
})();
