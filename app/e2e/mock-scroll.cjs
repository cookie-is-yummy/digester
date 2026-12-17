// Scroll sessions, chats and boards on the stand-in (a mock build, `npx vite build`, served on 4174): further pages
// asked for past the last item, the web offered once they run out, an earlier search kept above a new one, the place
// kept in a session, a finished answer's steps folded, scrolling from one video to the next in a chat's player, and a
// chat opened from a board without the New page in between.
// Usage: node e2e/mock-scroll.cjs <folder for screenshots>
const { chromium } = require('playwright');
const S = process.argv[2] ?? '.';
const APP = process.env.APP_URL ?? 'http://localhost:4174/';
const ok = (c, m) => {
  if (!c) {
    console.log('FAIL', m);
    process.exitCode = 1;
  } else console.log('ok', m);
};
const cur = (p) =>
  p
    .locator('.sd-carousel__card[aria-current]')
    .getAttribute('aria-label', { timeout: 1000 })
    .catch(() => null);
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource|Permissions policy|ErrorUtils/.test(m.text()) && errs.push(m.text()));
  await p.goto(APP);
  await p.waitForTimeout(800);

  // A scroll session: the first page, then more past its end, until the person's own results run out.
  await p
    .getByRole('radio', { name: /Scroll/ })
    .first()
    .click();
  await p.locator('[contenteditable], textarea').first().click();
  await p.keyboard.type('cooking videos');
  await p.keyboard.press('Enter');
  await p.waitForSelector('.sd-carousel__card[aria-current]', { timeout: 15000 });
  await p.waitForTimeout(600);
  const first = await p.locator('button.sd-carousel__card').count();
  await p.keyboard.press('End');
  await p.waitForTimeout(800);
  await p.keyboard.press('ArrowDown');
  await p.waitForTimeout(150);
  ok((await p.locator('.sd-feed-next').count()) > 0, 'past the last item, a loading card where the next page will be');
  ok((await p.locator('.sd-carousel__card--skeleton').count()) > 0, 'and skeleton thumbnails in the carousel');
  await p.screenshot({ path: `${S}/mock-scroll-loading.png` });
  await p.waitForTimeout(2800);
  ok((await p.locator('button.sd-carousel__card').count()) > first, 'the next page takes the loading card’s place');
  for (let i = 0; i < 5 && !(await p.locator('.sd-feed-end').count()); i++) {
    await p.keyboard.press('End');
    await p.waitForTimeout(800);
    await p.keyboard.press('ArrowDown');
    await p.waitForTimeout(2800);
  }
  ok(
    /Search the web/.test(
      await p
        .locator('.sd-feed-end')
        .innerText()
        .catch(() => ''),
    ),
    'once they run out, the end asks about the web',
  );

  // A new search keeps the old one above it.
  await p.keyboard.press('Home');
  await p.waitForTimeout(800);
  const search = p.getByRole('textbox', { name: 'Search' });
  await search.click();
  await search.fill('blender');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(500);
  await p.waitForSelector('.sd-carousel__card[aria-current]', { timeout: 15000 });
  await p.waitForTimeout(800);
  const startedAt = await cur(p);
  ok(startedAt && !/^1 of/.test(startedAt.replace(/^.*?(\d+ of)/, '$1')), `a new search starts at its own first item (${startedAt})`);
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  await p.keyboard.press('ArrowUp');
  await p.waitForTimeout(900);
  ok(
    /That’s the end of “cooking videos”/.test(
      await p
        .locator('.sd-viewer__end .sd-feed-end')
        .innerText()
        .catch(() => ''),
    ),
    'scrolling up reaches the end of the earlier search',
  );
  await p.screenshot({ path: `${S}/mock-scroll-between.png` });
  await p.keyboard.press('ArrowUp');
  await p.waitForTimeout(900);
  const upAgain = await cur(p);
  ok(upAgain && upAgain !== startedAt, `and then its last item (${upAgain})`);

  // Leaving and coming back keeps the place.
  await p.getByText('New', { exact: true }).first().click();
  await p.waitForTimeout(600);
  await p.locator('.sd-sidebar').getByText('cooking videos').first().click();
  await p.waitForTimeout(1200);
  ok((await cur(p)) === upAgain, `back in the session, on the same item (${await cur(p)})`);

  // A finished answer folds its steps under "Finished", and leaves out the step about drafts.
  await p.getByText('New', { exact: true }).first().click();
  await p.waitForTimeout(600);
  await p
    .getByRole('radio', { name: /Chat/ })
    .first()
    .click()
    .catch(() => {});
  await p.locator('[contenteditable], textarea').first().click();
  await p.keyboard.type('what should I cook tonight?');
  await p.keyboard.press('Enter');
  await p.waitForSelector('.sd-thinking__toggle', { timeout: 30000 });
  await p.waitForTimeout(500);
  ok((await p.locator('.sd-thinking__step').count()) === 0, 'a finished answer’s steps are folded');
  await p.locator('.sd-thinking__toggle').click();
  await p.waitForTimeout(400);
  const steps = await p.locator('.sd-thinking').first().innerText();
  ok((await p.locator('.sd-thinking__step').count()) > 0 && !/draft/i.test(steps), '“Finished” opens them, without the one about drafts');

  // A chat's player: scrolling moves to the next video, and back.
  await p.goto(new URL('chat.html', APP).href);
  await p.waitForTimeout(800);
  await p.locator('button.sd-media__play').first().click();
  await p.waitForTimeout(900);
  const opened = await p.locator('.sd-popout').getAttribute('aria-label');
  await p.mouse.move(720, 450);
  await p.mouse.wheel(0, 120);
  await p.waitForTimeout(900);
  const next = await p.locator('.sd-popout').getAttribute('aria-label');
  ok(next !== opened && (await p.locator('.sd-popout').count()) === 1, 'scrolling down in the player opens the next video');
  await p.waitForTimeout(400);
  await p.mouse.wheel(0, -120);
  await p.waitForTimeout(900);
  ok((await p.locator('.sd-popout').getAttribute('aria-label')) === opened, 'and up goes back');

  // From a board into a chat, without the New page in between.
  await p.goto(APP);
  await p.waitForTimeout(800);
  await p.locator('.sd-sidebar').getByText('Cosy low-poly room').first().click();
  await p.waitForTimeout(1500);
  await p.evaluate(() => {
    window.__sawHome = false;
    const check = () => {
      if ([...document.querySelectorAll('h1, h2')].some((h) => /what you want, when you want it/i.test(h.textContent || ''))) window.__sawHome = true;
    };
    new MutationObserver(check).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  await p.locator('.sd-sidebar').getByText('Search', { exact: true }).first().click();
  await p.waitForTimeout(400);
  await p.keyboard.type('A week of dinners');
  await p.waitForTimeout(800);
  await p.evaluate(() => {
    window.__sawHome = false;
  });
  await p.keyboard.press('Enter');
  await p.waitForTimeout(1500);
  ok(!(await p.evaluate(() => window.__sawHome)) && (await p.locator('.sd-response').count()) > 0, 'a chat opened from a board shows no New page first');

  ok(errs.length === 0, `no errors on the page${errs.length ? `: ${errs.join(' | ')}` : ''}`);
  await b.close();
})();
