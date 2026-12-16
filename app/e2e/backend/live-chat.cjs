// Chat against the real search-loop backend (fake model, made-up library): see README.md beside this file.
const BACK = process.env.BACKEND_URL ?? 'http://127.0.0.1:8765'; // the desktop stand-in serves the app and /app from one address
const { chromium } = require('playwright');
const S = process.argv[2] ?? '.';
const APP = process.env.APP_URL ?? 'http://localhost:4173/';
const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
const idle = (p) => p.waitForFunction(() => !document.querySelector('.sd-response[aria-busy]'), null, { timeout: 60000 });
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
  const errs = [], reqs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errs.push(m.text()));
  p.on('response', (r) => r.status() >= 400 && errs.push(`${r.status()} ${new URL(r.url()).pathname}${new URL(r.url()).search}`));
  p.on('request', (r) => r.url().startsWith(BACK + '/app') && reqs.push(`${r.method()} ${new URL(r.url()).pathname} ${r.postData() ?? ''}`.slice(0, 220)));
  await p.goto(APP);
  await p.waitForTimeout(800);

  // 1. pickers start at the server's defaults
  const opts = await p.locator('.sd-prompt-options').first().innerText().catch(() => '');
  ok(/Sonnet/.test(opts) && /Manual/.test(opts), `pickers: ${opts.replace(/\s+/g, ' ')}`);

  // 2. a chat turn
  await p.click('.sd-prompt__input');
  await p.keyboard.type('any watercolor ideas in my saves?');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(400);
  await idle(p);
  await p.waitForTimeout(500);
  const chatReq = reqs.find((r) => r.startsWith('POST /app/chat'));
  ok(chatReq && !chatReq.includes('"history"'), 'no history sent');
  ok(chatReq && chatReq.includes('"permission":"manual"') && chatReq.includes('"model":"sonnet-5.5"') && chatReq.includes('"effort":"medium"'), 'options sent');
  ok(await p.locator('.sd-response').first().innerText().then((t) => t.includes('Watercolor portrait lesson 1')), 'answer drawn');
  ok(await p.locator('.sd-media').count() >= 1, 'card drawn');
  ok(await p.locator('.sd-citation').count() >= 1, 'chip drawn');
  ok(await p.locator('.sd-response__paragraph.sd-response__word').count() >= 1, 'shown a paragraph at a time (A-013 F7)');
  await p.waitForTimeout(800);
  ok(reqs.some((r) => r.startsWith('PUT /app/workspace/chats/')), 'turn kept on the server');

  // 3. rating
  await p.getByRole('button', { name: 'Good response' }).first().click();
  await p.waitForTimeout(800);
  ok(reqs.some((r) => r.startsWith('POST /app/feedback') && r.includes('"responseId":"r')), 'rating sent with response id');
  ok(await p.getByRole('button', { name: 'Good response' }).first().getAttribute('aria-pressed') === 'true', 'thumb stays lit');

  // 4. too long
  await p.click('.sd-prompt__input');
  await p.locator('.sd-prompt__input').fill('x'.repeat(8100));
  await p.waitForTimeout(300);
  ok(await p.locator('.sd-prompt__count[data-over]').count() === 1, 'over the limit says so');
  const before = reqs.filter((r) => r.startsWith('POST /app/chat')).length;
  await p.keyboard.press('Enter');
  await p.waitForTimeout(500);
  ok(reqs.filter((r) => r.startsWith('POST /app/chat')).length === before, 'a message over the limit is not sent');
  await p.screenshot({ path: `${S}/live1-long.png` });
  await p.locator('.sd-prompt__input').fill('');

  // 5. reopen from the server's record after a reload
  await p.reload();
  await p.waitForTimeout(1200);
  await p.locator('.sd-row', { hasText: 'any watercolor' }).first().click();
  await p.waitForTimeout(1500);
  ok(await p.locator('.sd-turn').count() === 1, 'reopened chat shows its turn');
  ok(await p.getByRole('button', { name: 'Good response' }).first().getAttribute('aria-pressed') === 'true', 'rating kept');

  // 6. a slow turn, left and reopened while it runs
  await p.click('.sd-prompt__input');
  await p.keyboard.type('slow one: more watercolor please');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(1500);
  await p.locator('.sd-row', { hasText: 'New' }).first().click();
  await p.waitForTimeout(800);
  await p.locator('.sd-row', { hasText: 'any watercolor' }).first().click();
  await p.waitForTimeout(1200);
  const n = await p.locator('.sd-turn').count();
  ok(n === 2, `reopened while running: ${n} turns`);
  ok(await p.locator('.sd-response[aria-busy]').count() === 1, 'the running turn shows as under way');
  await p.screenshot({ path: `${S}/live1-running.png` });
  await idle(p);
  await p.waitForTimeout(800);
  ok(await p.locator('.sd-turn').count() === 2 && (await p.locator('.sd-turn').nth(1).innerText()).includes('Watercolor portrait lesson 1'), 'its answer arrives without a reload');
  await p.screenshot({ path: `${S}/live1-done.png` });

  // 7. "Scroll through these" (A-013 F8): a scroll session seeded from the chat's id and, since mvp111, from the one
  // answer the button is under. The button under the first answer is pressed after a second answer has arrived.
  await p.getByRole('button', { name: 'Scroll through these' }).first().click();
  await p.waitForSelector('.sd-embed', { timeout: 60000 });
  await p.waitForTimeout(2600);
  const seed = reqs.find((r) => r.startsWith('POST /app/feed-search') && r.includes('"fromChatId":"chat_'));
  ok(!!seed && seed.includes('"query":""'), `seeded from the chat, with no query: ${(seed ?? '').slice(0, 120)}`);
  ok(!!seed && /"fromResponseId":"r\d+"/.test(seed), 'and from the answer the button is under');
  ok(await p.locator('.sd-embed').count() >= 1, 'its cards drawn');
  ok((await p.locator('.sd-feed-query__input').inputValue()) === 'any watercolor ideas in my saves?', 'under that answer’s question, not the chat’s last');
  await p.screenshot({ path: `${S}/live1-scroll.png` });

  console.log('errors', JSON.stringify(errs));
  console.log(reqs.join('\n'));
  await b.close();
})();
