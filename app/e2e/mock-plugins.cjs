// The Plugins page on the stand-in (a mock build, `npx vite build`, served on 4174), on the design system: no hairline
// under the plugins at the bottom of a list (the last one; two to a row, the last two), "Your plugins" in at most five
// lines (all of them when they fit, else four and a last line naming the rest, which opens them all), and the toolbar
// made of the system's pieces.
// Usage: node e2e/mock-plugins.cjs <folder for screenshots>
const { chromium } = require('playwright');
const S = process.argv[2] ?? '.';
const APP = process.env.APP_URL ?? 'http://localhost:4174/';
const ok = (c, m) => {
  if (!c) {
    console.log('FAIL', m);
    process.exitCode = 1;
  } else console.log('ok', m);
};
// Whether each item of a list draws its hairline, in order.
const lines = (list) => list.locator(':scope > li').evaluateAll((lis) => lis.map((li) => getComputedStyle(li, '::after').content !== 'none'));
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource|Permissions policy|ErrorUtils/.test(m.text()) && errs.push(m.text()));
  await p.goto(APP);
  await p.waitForTimeout(800);
  await p
    .locator('.sd-sidebar')
    .getByRole('button', { name: /^Plugins/ })
    .first()
    .click();
  await p.waitForSelector('.sd-plugin-row');
  const yours = p.locator('.sd-plugin-list[aria-label="Your plugins"]');
  const toAdd = p.locator('.sd-plugin-list[aria-label="Plugins to add"]');

  // The toolbar: a field, segments, a ghost icon button and the primary button.
  ok((await p.locator('.sd-plugins-toolbar .sd-segmented [role=radio]').count()) === 3, 'the type choices are the system’s segments');
  ok((await p.locator('.sd-plugins-toolbar .sd-btn--ghost.sd-btn--icon').count()) === 1, 'the filter is a ghost icon button');
  ok((await p.locator('.sd-plugins-toolbar .sd-btn--primary', { hasText: 'Add' }).count()) === 1, '“Add” is the primary button');
  ok(
    (await p.locator('.sd-plugins-toolbar .sd-plugins-search').evaluate((e) => getComputedStyle(e).height)) ===
      (await p.locator('.sd-plugins-toolbar .sd-btn--primary').evaluate((e) => getComputedStyle(e).height)),
    'the search is as tall as the buttons',
  );
  ok(
    (await p.locator('.sd-plugins__heading').evaluate((e) => getComputedStyle(e).fontSize)) ===
      (await p.evaluate(() => {
        const s = document.createElement('span');
        s.style.font = 'var(--sd-type-display)';
        document.body.append(s);
        const f = getComputedStyle(s).fontSize;
        s.remove();
        return f;
      })),
    'the title is the display step',
  );

  // Five installed: all five, no last line, and no hairline under the last.
  {
    const l = await lines(yours);
    ok(l.length === 5 && (await p.locator('.sd-plugin-more').count()) === 0, `five installed: five rows, no last line (${l.length})`);
    ok(l.slice(0, -1).every(Boolean) && !l[l.length - 1], `a hairline under each row but the last (${l})`);
    const c = await lines(toAdd);
    ok(c.slice(0, -2).every(Boolean) && !c[c.length - 1] && !c[c.length - 2], `two to a row: none under the last two cards (${c.length} cards)`);
  }
  await p.screenshot({ path: `${S}/mock-plugins-five.png` });

  // Two more: four rows and a last line naming the other three, which opens them all.
  for (const name of ['X', 'Reddit']) {
    await p.locator('.sd-plugin-card', { hasText: name }).first().hover();
    await p
      .getByRole('button', { name: `Add ${name}` })
      .first()
      .click();
    await p.waitForTimeout(400);
  }
  await p.mouse.move(5, 5);
  {
    const l = await lines(yours);
    const more = p.locator('.sd-plugin-more');
    ok(l.length === 5 && (await yours.locator('.sd-plugin-row:not(.sd-plugin-more)').count()) === 4, `seven installed: four rows and a last line (${l.length} lines)`);
    const text = await more.innerText();
    ok(text === 'Reddit, X and YouTube', `the last line names the rest (${text})`);
    ok(l.slice(0, -1).every(Boolean) && !l[l.length - 1], `no hairline under the last line (${l})`);
    await more.hover();
    await p.waitForTimeout(250);
    ok((await more.evaluate((e) => getComputedStyle(e).backgroundColor)) !== 'rgba(0, 0, 0, 0)', 'the last line fills when pointed at');
    await p.screenshot({ path: `${S}/mock-plugins-seven.png` });
    await more.locator('.sd-plugin__open').click();
    await p.waitForSelector('.sd-plugins__back');
    ok((await p.locator('.sd-plugins__heading').innerText()) === 'Your plugins', 'it opens “Your plugins”');
    const all = await lines(p.locator('.sd-plugin-list[aria-label="Your plugins"]'));
    ok(all.length === 7 && !all[6] && all.slice(0, -1).every(Boolean), `all seven, none under the last (${all})`);
    await p.locator('.sd-plugins__back').click();
    await p.waitForSelector('.sd-plugin-more');
  }

  // After a search, fewer cards: still no hairline under the last two.
  await p.locator('.sd-plugins-search__input').fill('data');
  await p.waitForTimeout(300);
  {
    const c = await lines(toAdd);
    ok(c.length > 1 && c.length < 9 && !c[c.length - 1] && !c[c.length - 2], `after a search: none under the last two cards (${c.length} cards)`);
  }

  ok(errs.length === 0, `no errors (${errs.join(' | ')})`);
  await b.close();
})();
