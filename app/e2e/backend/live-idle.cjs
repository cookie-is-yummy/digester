// A scroll session that goes still ends, and scrolling on is a new one (search-loop A-060), against the real
// backend with MVP_SESSIONS_LIVE=1 and the app built with VITE_SESSIONS_TRACK=1. The five minutes are a clock
// moved forward, not waited.
const BACK = process.env.BACKEND_URL ?? 'http://127.0.0.1:8765'; // the desktop stand-in serves the app and /app from one address
const { chromium } = require('playwright');
const APP = process.env.APP_URL ?? 'http://localhost:4173/';
const API = BACK + '/app';
const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
  await p.clock.install();
  const puts = [];
  p.on('request', (r) => r.method() === 'PUT' && /\/app\/history\/sessions\/[^/]+$/.test(new URL(r.url()).pathname) && puts.push({ path: new URL(r.url()).pathname, body: JSON.parse(r.postData() || '{}') }));
  await p.goto(APP);
  await p.waitForTimeout(800);
  await p.locator('.sd-row', { hasText: 'New' }).first().click();
  await p.waitForTimeout(600);
  await p.getByRole('radio', { name: 'Scroll session', exact: true }).click();
  await p.click('.sd-prompt__input');
  await p.keyboard.type('cooking videos');
  await p.keyboard.press('Enter');
  await p.waitForSelector('.sd-embed', { timeout: 30000 });
  await p.waitForTimeout(3500);
  await p.waitForTimeout(4500); // the first card stays in focus
  const total = (s) => (s ? s.items : []).reduce((n, i) => n + (i.seconds || 0), 0);
  const first = puts[puts.length - 1];
  ok(!!first && !first.body.ended, `the session is sent while it is scrolled (${puts.length} sent)`);
  const sid = first ? first.path.split('/').pop() : '';
  const read = (id) => p.evaluate(async ([api, i]) => (await (await fetch(`${api}/history/sessions?limit=10`)).json()).sessions.find((s) => s.id === i), [API, id]);

  // 1. four minutes with nothing done: still going, and the minutes count (something long may be on screen)
  await p.clock.fastForward(4 * 60 * 1000);
  await p.waitForTimeout(2500);
  ok(!puts.some((x) => x.body.ended), 'four minutes with nothing done does not end it');
  await p.keyboard.press('Shift'); // something done: the four minutes stand
  await p.waitForTimeout(1500);

  // 2. five minutes with nothing done: it ends where it went still, and those minutes are not counted
  const counted = await p.evaluate(() => Date.now());
  await p.clock.fastForward(5 * 60 * 1000 + 3000);
  await p.waitForTimeout(3000);
  const end = puts.filter((x) => x.body.ended).pop();
  ok(!!end && end.path.endsWith(`/${sid}`), 'five minutes with nothing done ends the session');
  const went = end ? Date.parse(end.body.endedAt) : NaN;
  ok(went - counted > 25000 && went - counted < 36000, `it ends where it went still, half a minute counted for what was on screen (${Math.round((went - counted) / 1000)} s after the last thing done)`);
  const kept = await read(sid);
  ok(!!kept && kept.status === 'ended', `History holds it as ended (${kept ? kept.status : 'not kept'})`);
  const secs = total(kept);
  ok(secs >= 270 && secs <= 292, `the four minutes count, and half a minute of the five still ones (${secs} s)`);
  ok(!!kept && kept.duration.estimated === false && Math.abs(kept.duration.minutes - secs / 60) < 0.06, `its length is that measured time (${kept ? kept.duration.minutes : '?'} min)`);
  ok(!!kept && !('ended' in kept), 'the app\'s word that it ended is not served back');

  // 3. carrying on afterwards is a new session of the same scroll
  const n = puts.length;
  await p.keyboard.press('Shift'); // back at it, the same card still in focus
  await p.waitForTimeout(8000);
  const next = puts.slice(n).pop();
  ok(!!next && next.path.endsWith(`/${sid}_p2`), `what is watched afterwards is a new session (${next ? next.path.split('/').pop() : 'nothing sent'})`);
  const two = await read(`${sid}_p2`);
  ok(!!two && two.status === 'running' && total(two) < 60, `it starts from nothing and is going (${two ? `${two.status}, ${total(two)} s` : 'not kept'})`);
  const old = await read(sid);
  ok(!!old && total(old) === secs && old.status === 'ended', 'the ended one stays as it was');

  // 4. the page is loaded again: History opens the new session as the scroll it belongs to, and what is watched
  //    there goes on under the new session, not the ended one
  await p.reload();
  await p.waitForTimeout(1200);
  await p.locator('.sd-row', { hasText: 'History' }).first().click();
  await p.waitForSelector('.sd-wheel__item', { state: 'attached', timeout: 10000 });
  await p.waitForTimeout(800);
  await p.locator('.sd-wheel__item[aria-current]').evaluate((el) => el.click());
  await p.waitForSelector('.sd-embed', { timeout: 15000 }).catch(() => undefined);
  ok(await p.locator('.sd-embed').count() >= 1 && await p.locator('.sd-wheel__item').count() === 0, 'History opens the new session as its scroll');
  const m = puts.length;
  await p.waitForTimeout(7000); // the fresh page tries the scroll's first session, which has ended
  await p.keyboard.press('Shift');
  await p.waitForTimeout(7000);
  const after = puts.slice(m).filter((x) => x.path.endsWith(`/${sid}_p2`)).pop();
  ok(!!after, `after a reload, what is watched goes to the session still going (${puts.slice(m).map((x) => x.path.split('/').pop().slice(-8)).join(', ') || 'nothing sent'})`);
  const grown = await read(`${sid}_p2`);
  ok(!!grown && grown.status === 'running' && total(grown) > total(two), `and it grows (${total(two)} s, then ${grown ? total(grown) : '?'} s)`);
  ok(total(await read(sid)) === secs, 'the ended one still stays as it was');
  if (process.env.IDLE_DEBUG) for (const x of puts) console.log(x.path.split('/').pop(), x.body.ended || '', x.body.endedAt || '', x.body.items.map((i) => `${i.id.slice(0, 12)}:${i.seconds}`).join(' '));
  await b.close();
})();
