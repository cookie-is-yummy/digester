// Stop, against the real search-loop backend (fake model): the button also tells the server (mvp102).
const { chromium } = require('playwright');
const APP = process.env.APP_URL ?? 'http://localhost:4173/';
const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
  const cancels = [];
  // The reply is read on the way through: the page's own copy of it is not always handed to the `response` event.
  await p.route(/\/cancel$/, async (route) => {
    const r = await route.fetch();
    cancels.push({ path: new URL(route.request().url()).pathname, status: r.status(), body: await r.text() });
    await route.fulfill({ response: r });
  });
  await p.goto(APP);
  await p.waitForTimeout(800);

  // 1. a chat turn that takes a while (the harness's "slow"), stopped while it runs
  await p.click('.sd-prompt__input');
  await p.keyboard.type('slow one: stop me part way');
  await p.keyboard.press('Enter');
  const stop = p.getByRole('button', { name: 'Stop answering' });
  await stop.waitFor({ timeout: 10000 });
  ok(true, 'a stop button while the answer is written');
  await p.waitForTimeout(1500);
  await stop.click();
  await p.waitForTimeout(1500);
  const chat = cancels.find((c) => /^\/app\/chat\/[^/]+\/cancel$/.test(c.path));
  ok(!!chat, `the stop reached the server: ${chat ? chat.path.replace(/chat_[^/]+/, 'chat_…') : 'no request'}`);
  ok(!!chat && chat.status === 200 && /"cancelled": ?true/.test(chat.body), `and the server stopped the turn in hand: ${chat ? chat.body : ''}`);
  ok(await p.locator('.sd-response[aria-busy]').count() === 0, 'the page no longer shows it as under way');

  // 2. the next turn is not held up behind the stopped one
  await p.click('.sd-prompt__input');
  await p.keyboard.type('any watercolor ideas in my saves?');
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => !document.querySelector('.sd-response[aria-busy]'), null, { timeout: 30000 });
  await p.waitForTimeout(600);
  ok((await p.locator('.sd-turn').last().innerText()).includes('Watercolor'), 'the next question is answered');
  // 3. Settings › Usage shows today's spend against the day's cap, read from the backend (GET /app/usage; mvp102)
  await p.keyboard.press('Control+,');
  await p.locator('.sd-settings__nav-item', { hasText: 'Usage' }).click();
  const row = p.locator('.sd-settings__row', { hasText: 'Answers and searches' }).locator('.sd-settings__value');
  await p.waitForFunction(() => [...document.querySelectorAll('.sd-settings__value')].some((e) => /of \$/.test(e.textContent)), null, { timeout: 8000 }).catch(() => undefined);
  ok(/^\$\d+\.\d\d of \$\d+\.\d\d today/.test(await row.innerText()), `Settings › Usage shows today's figure (${await row.innerText()})`);
  await b.close();
})();
