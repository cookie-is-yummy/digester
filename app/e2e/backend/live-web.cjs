// "Allow web search" as a card under an answer (search-loop A-062), against the real backend with made-up
// models and MVP_WEB_OFFER=1: no card for a question about the history, the card for one from outside it, nothing
// allowed before the press, the press as the yes, the question asked again once, and the card kept as settled.
const BACK = process.env.BACKEND_URL ?? 'http://127.0.0.1:8765'; // the desktop stand-in serves the app and /app from one address
const { chromium } = require('playwright');
const APP = process.env.APP_URL ?? 'http://localhost:4173/';
const API = BACK + '/app';
const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
const idle = (p) => p.waitForFunction(() => !document.querySelector('.sd-response[aria-busy]'), null, { timeout: 60000 });
const ask = async (p, text) => {
  await p.click('.sd-prompt__input');
  await p.keyboard.type(text);
  await p.keyboard.press('Enter');
  await p.waitForTimeout(400);
  await idle(p);
  await p.waitForTimeout(600);
};
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
  const patches = [];
  const chats = [];
  p.on('request', (r) => {
    const path = new URL(r.url()).pathname;
    if (r.method() === 'PATCH' && path === '/app/settings') patches.push(JSON.parse(r.postData() || '{}'));
    if (r.method() === 'POST' && path === '/app/chat') chats.push(JSON.parse(r.postData() || '{}').prompt);
  });
  p.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 300)));
  const web = () => p.evaluate(async (api) => (await (await fetch(`${api}/settings`)).json()).web, API);
  await p.goto(APP);
  await p.waitForTimeout(800);
  ok((await web()).open === false, 'web search starts off');

  // 1. a question about their own history: an answer, no card
  await ask(p, 'what did I save about watercolor?');
  ok(await p.locator('.sd-answer-web').count() === 0, 'a question about the history gets no card');

  // 2. a question from outside it: the answer, then the card under it, in the backend's words
  const Q = 'what is the tallest mountain in South America?';
  await ask(p, Q);
  await p.waitForSelector('.sd-answer-web', { timeout: 10000 }).catch(() => undefined);
  const card = p.locator('.sd-answer-web');
  ok(await card.count() === 1, 'a question from outside it gets one card');
  ok(await card.locator('.sd-answer-rule__title').innerText().catch(() => '') === 'Allow web search for questions like this one?', 'the card asks the question');
  const detail = await card.locator('.sd-answer-rule__preview').innerText().catch(() => '');
  ok(/Only the few words of that search leave this computer/.test(detail) && /Anthropic/.test(detail) && /never a handle or a title from your history/.test(detail), 'and says what would leave the computer, and to whom');
  ok((await web()).open === false && patches.length === 0, 'the card allows nothing by itself');

  // 3. the card is kept with the turn
  await p.reload();
  await p.waitForTimeout(1500);
  if (!(await p.locator('.sd-answer-web').count())) {
    await p.locator('.sd-row', { hasText: /watercolor|tallest/i }).first().click().catch(() => undefined);
    await p.waitForTimeout(1200);
  }
  ok(await p.locator('.sd-answer-web').count() === 1, 'the card is kept with the turn');

  // 4. the press is the yes, and the same question is asked again, once
  const before = chats.length;
  await p.locator('.sd-answer-web').getByRole('button', { name: 'Allow web search', exact: true }).click();
  await p.waitForTimeout(600);
  await idle(p);
  await p.waitForTimeout(800);
  ok(patches.length === 1 && patches[0].web && patches[0].web.consent === true && Object.keys(patches[0]).length === 1, `one yes is sent (${patches.length})`);
  ok((await web()).open === true, 'web search is on');
  ok(chats.length === before + 1 && chats[chats.length - 1] === Q, `the same question is asked again, once (${chats.length - before})`);
  ok(await p.locator('.sd-answer-web').getByRole('button').count() === 0, 'the card has no button left');
  const said = await p.locator('.sd-answer-web .sd-answer-rule__said').first().innerText().catch(() => '');
  ok(said === 'Web search is on. Asking again.', `and says web search is on (${said})`);
  ok(await p.locator('.sd-answer-web').count() === 1, 'the answer that follows has no card');

  // 5. after a reload the kept card reads as settled
  await p.reload();
  await p.waitForTimeout(1500);
  if (!(await p.locator('.sd-answer-web').count())) {
    await p.locator('.sd-row', { hasText: /watercolor|tallest/i }).first().click().catch(() => undefined);
    await p.waitForTimeout(1200);
  }
  ok(await p.locator('.sd-answer-web').count() === 1 && await p.locator('.sd-answer-web').getByRole('button').count() === 0, 'a kept card of an allowed search has no button');

  // put back, so the checks after this one start as before
  await p.evaluate(async (api) => fetch(`${api}/settings`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ web: { consent: false } }) }), API);
  ok((await web()).open === false, 'put back to off for the checks after this one');
  await b.close();
})();
