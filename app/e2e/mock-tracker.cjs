// The Tracker page on the stand-in (a mock build, `npx vite build`, served on 4174), on the design system (A-013 F75):
// the page's column and title as every page's, the options button, the range and kind dropdowns, the advanced stats'
// segments, the day panel's close button, chart labels kept at their size, and no errors.
// Usage: node e2e/mock-tracker.cjs <folder for screenshots>
const { chromium } = require('playwright');
const S = process.argv[2] ?? '.';
const APP = process.env.APP_URL ?? 'http://localhost:4174/';
const ok = (c, m) => {
  if (!c) {
    console.log('FAIL', m);
    process.exitCode = 1;
  } else console.log('ok', m);
};
const css = (loc, prop) => loc.evaluate((e, k) => getComputedStyle(e)[k], prop);
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource|Permissions policy|ErrorUtils/.test(m.text()) && errs.push(m.text()));
  await p.goto(APP);
  await p.waitForTimeout(800);
  const nav = async (name) => {
    await p
      .locator('.sd-sidebar')
      .getByRole('button', { name: new RegExp('^' + name) })
      .first()
      .click();
    await p.waitForTimeout(800);
  };
  await nav('Rules');
  const rules = await p.locator('.sd-rules__heading').evaluate((e) => {
    const c = e.parentElement.getBoundingClientRect();
    return { x: e.getBoundingClientRect().x, y: e.getBoundingClientRect().y, w: c.width, size: getComputedStyle(e).fontSize, face: getComputedStyle(e).fontFamily };
  });
  await nav('Tracker');
  await p.waitForSelector('.sd-heatmap__day');
  await p.waitForTimeout(800);

  // The page: Rules' column and title.
  const own = await p.locator('.sd-tracker__heading').evaluate((e) => {
    const c = e.closest('.sd-tracker__column').getBoundingClientRect();
    return { x: e.getBoundingClientRect().x, y: e.getBoundingClientRect().y, w: c.width, size: getComputedStyle(e).fontSize, face: getComputedStyle(e).fontFamily };
  });
  ok(Math.abs(own.x - rules.x) < 1 && Math.abs(own.y - rules.y) < 1, `the title sits where Rules’ does (${own.x.toFixed(1)}, ${own.y.toFixed(1)})`);
  ok(own.size === rules.size && own.face === rules.face, `at the display step (${own.size})`);

  // The pieces.
  ok((await p.locator('.sd-tracker__tool.sd-btn--ghost.sd-btn--icon').count()) === 1, 'the options button is a ghost icon button');
  ok((await p.locator('.sd-heat-bar .sd-select.sd-select--ghost').count()) === 2, 'the range and the kind are the system’s ghost dropdowns');
  await p.locator('.sd-heat-bar .sd-select').first().click();
  await p.waitForTimeout(300);
  ok((await p.getByRole('menu').count()) === 1, 'the range opens its menu');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  const periods = p.getByRole('radiogroup', { name: 'Period' });
  ok(
    (await periods.locator('.sd-segmented__option').count()) === 4 && (await periods.evaluate((e) => e.classList.contains('sd-segmented'))),
    'the period is the system’s segments',
  );
  await periods.getByRole('radio', { name: 'Last 3 months' }).click();
  await p.waitForTimeout(500);
  ok((await periods.getByRole('radio', { name: 'Last 3 months' }).getAttribute('aria-checked')) === 'true', 'choosing one checks it');
  ok((await p.getByRole('radiogroup', { name: 'Count' }).locator('.sd-segmented__option').count()) === 2, 'things or time is too');

  // Chart labels keep their size; text is in the tiers.
  // Sizes show at the app's zoom: the display step (23px) shows at the title's size, so 7.23px shows at the same ratio.
  const zoom = parseFloat(own.size) / 23;
  const label = parseFloat(await css(p.locator('.sd-heatmap__label').first(), 'fontSize'));
  ok(Math.abs(label - 7.23 * zoom) < 0.05, `the heatmap’s labels keep their size (${label.toFixed(2)}px shown)`);
  const tile = await p
    .locator('.sd-tile')
    .first()
    .evaluate((e) => e.getBoundingClientRect().height);
  const detail = await p
    .locator('.sd-tile__detail')
    .first()
    .evaluate((e) => e.getBoundingClientRect().height);
  ok(detail < 20, `a tile’s date range keeps to one line (${detail.toFixed(1)}px, the tile ${tile.toFixed(1)}px)`);
  await p.screenshot({ path: `${S}/mock-tracker.png` });

  // A day: its close button is a small ghost icon button.
  await p.locator('.sd-heatmap__day').nth(300).click();
  await p.waitForSelector('.sd-day');
  ok((await p.locator('.sd-day__close.sd-btn--ghost.sd-btn--icon.sd-btn--sm').count()) === 1, 'a day’s close is a small ghost icon button');
  await p.locator('.sd-day__close').click();
  await p.waitForTimeout(400);
  ok((await p.locator('.sd-day').count()) === 0, 'and closes it');

  console.log('errors', JSON.stringify(errs));
  ok(errs.length === 0, 'no errors on the page');
  await b.close();
})();
