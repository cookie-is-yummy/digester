// A scroll session is measured as it's scrolled and sent to History (search-loop A-043; mvp103), against the real
// backend with MVP_SESSIONS_LIVE=1 and the app built with VITE_SESSIONS_TRACK=1.
const BACK = process.env.BACKEND_URL ?? 'http://127.0.0.1:8765'; // the desktop stand-in serves the app and /app from one address
const { chromium } = require('playwright');
const APP = process.env.APP_URL ?? 'http://localhost:4173/';
const API = BACK + '/app';
const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
  const puts = [];
  p.on('request', (r) => r.method() === 'PUT' && /\/app\/history\/sessions\/[^/]+$/.test(new URL(r.url()).pathname) && puts.push({ path: new URL(r.url()).pathname, body: JSON.parse(r.postData() || '{}') }));
  await p.goto(APP);
  await p.waitForTimeout(800);

  // 1. a scroll session; its first card stays in focus, then the next one
  await p.locator('.sd-row', { hasText: 'New' }).first().click();
  await p.waitForTimeout(600);
  await p.getByRole('radio', { name: 'Scroll session', exact: true }).click();
  await p.click('.sd-prompt__input');
  await p.keyboard.type('cooking videos');
  await p.keyboard.press('Enter');
  await p.waitForSelector('.sd-embed', { timeout: 30000 });
  ok(puts.length === 0, 'nothing is sent before anything has been watched');
  await p.waitForTimeout(3500);
  for (let i = 0; i < 2; i++) {
    await p.mouse.move(720, 500);
    await p.mouse.wheel(0, 900);
    await p.waitForTimeout(500);
  }
  await p.waitForTimeout(7500); // the second card in focus, then the send (4 s after the last change)
  const last = puts[puts.length - 1];
  ok(!!last && /^\/app\/history\/sessions\/scroll_/.test(last.path), `the session is sent under the scroll session's own id (${puts.length} sent)`);
  const items = last ? last.body.items : [];
  ok(items.length >= 1 && items.every((i) => i.seconds >= 1 && !Number.isNaN(Date.parse(i.seenAt)) && /^https?:/.test(i.url)), `each item says when it was seen and for how long (${items.map((i) => i.seconds).join(', ')} s)`);
  ok(last && Object.keys(last.body).sort().join() === 'duration,id,items,run,source,startedAt', 'only the session is sent: its id, start, length, items and which page load measured it');

  // 2. the backend keeps it as a session the app measured, still running
  const sid = last ? last.path.split('/').pop() : '';
  const kept = await p.evaluate(async ([api, id]) => (await (await fetch(`${api}/history/sessions?limit=5`)).json()).sessions.find((s) => s.id === id), [API, sid]);
  ok(kept && kept.source === 'app' && kept.items.length === items.length, `History holds it (${kept ? `${kept.source}, ${kept.status ?? 'no status'}` : 'not kept'})`);

  const total = (s) => (s ? s.items : []).reduce((n, i) => n + (i.seconds || 0), 0);
  ok(!!kept && kept.duration.estimated === false && Math.abs(kept.duration.minutes - total(kept) / 60) < 0.06 && !('figures' in kept.duration),
    `its length is the time measured, not an estimate (${kept ? `${kept.duration.minutes} min of ${total(kept)} s` : 'none'})`);
  ok(!!kept && !('run' in kept) && kept.items.every((i) => !('by' in i)), 'which page load measured what is not served back');

  // 3. the page is loaded again (what was measured in the page is gone); History lists the session first, and
  //    opening it goes back to the scroll session as it was left
  await p.reload();
  await p.waitForTimeout(1200);
  await p.locator('.sd-row', { hasText: 'History' }).first().click();
  await p.waitForSelector('.sd-wheel__item', { state: 'attached', timeout: 10000 });
  await p.waitForTimeout(800);
  ok((await p.locator('.sd-digest__fact--plain').allInnerTexts()).every((t) => t !== 'Imported'), 'the session in focus is not an imported one');
  await p.locator('.sd-wheel__item[aria-current]').evaluate((el) => el.click());
  await p.waitForSelector('.sd-embed', { timeout: 15000 }).catch(() => undefined);
  ok(await p.locator('.sd-embed').count() >= 1 && await p.locator('.sd-wheel__item').count() === 0, 'opening it from History shows the scroll session again');

  // 4. scrolled on after the reload: the session grows; what was kept before stays, under the first start
  const before = puts.length;
  await p.waitForTimeout(2500);
  await p.mouse.move(720, 500);
  await p.mouse.wheel(0, 900);
  await p.waitForTimeout(8000);
  ok(puts.length > before, `it is sent again after the reload (${puts.length - before} more)`);
  const after = await p.evaluate(async ([api, id]) => (await (await fetch(`${api}/history/sessions?limit=5`)).json()).sessions.find((s) => s.id === id), [API, sid]);
  const urls = new Set((after ? after.items : []).map((i) => i.url));
  ok(!!after && kept.items.every((i) => urls.has(i.url)) && after.items.length >= kept.items.length, `what was measured before the reload is still there (${kept.items.length} then, ${after ? after.items.length : 0} now)`);
  ok(!!after && after.startedAt === kept.startedAt, 'and it still starts when it first did');
  ok(total(after) > total(kept) && after.items.every((i) => i.seconds >= (kept.items.find((k) => k.url === i.url) || { seconds: 0 }).seconds),
    `the time of the two page loads adds up (${total(kept)} s, then ${total(after)} s)`);

  // 5. the window is no longer the one in front: the clock stops, and starts again when it is back (A-057)
  const read = () => p.evaluate(async ([api, id]) => (await (await fetch(`${api}/history/sessions?limit=5`)).json()).sessions.find((s) => s.id === id), [API, sid]);
  await p.mouse.wheel(0, -900); // back to a card, so something is in focus and being counted
  await p.waitForTimeout(6500);
  ok(total(await read()) > total(after), `a card is in focus and its time is counted (${total(after)} s, then ${total(await read())} s)`);
  await p.evaluate(() => { document.hasFocus = () => false; window.dispatchEvent(new Event('blur')); });
  await p.waitForTimeout(1500);
  const left = total(await read());
  await p.waitForTimeout(6000);
  const still = total(await read());
  ok(still === left, `no time is counted while the window is behind another (${left} s, then ${still} s)`);
  await p.evaluate(() => { delete document.hasFocus; window.dispatchEvent(new Event('focus')); });
  await p.waitForTimeout(5000);
  // away again: what was counted since it came back is sent at once
  await p.evaluate(() => { document.hasFocus = () => false; window.dispatchEvent(new Event('blur')); });
  await p.waitForTimeout(1500);
  const back = await read();
  ok(total(back) >= still + 3 && total(back) - still <= 7, `and it counts again once the window is back, without the time away (${still} s, then ${total(back)} s)`);
  // focus leaves from inside an embedded player: the window hears no event, so the page has to ask (A-057)
  await p.evaluate(() => { delete document.hasFocus; window.dispatchEvent(new Event('focus')); });
  await p.waitForTimeout(1500);
  await p.evaluate(() => { document.hasFocus = () => false; }); // no event at all
  await p.waitForTimeout(3000); // noticed within a second, and sent then
  const quiet = total(await read());
  await p.waitForTimeout(5000);
  ok(total(await read()) === quiet, `leaving with no event still stops the clock (${quiet} s, then ${total(await read())} s)`);
  await p.evaluate(() => { delete document.hasFocus; });
  await p.waitForTimeout(4000);
  await p.evaluate(() => { document.hasFocus = () => false; });
  await p.waitForTimeout(3000);
  const again = total(await read());
  ok(again >= quiet + 2 && again <= quiet + 6, `and coming back with no event starts it again (${quiet} s, then ${again} s)`);
  ok(back.duration.estimated === false && Math.abs(back.duration.minutes - total(back) / 60) < 0.06, `the session's length is still what was measured (${back.duration.minutes} min)`);
  await b.close();
})();
