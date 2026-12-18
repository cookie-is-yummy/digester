// The Rules page on the stand-in (a mock build, `npx vite build`, served on 4174), on the design system (A-013 F73):
// the page title at the display step, the toolbar of system buttons (shared with Projects and Boards), a rule's page
// with the primary button and the larger switch, and the editor's fields, dropdowns and buttons.
// Switching tabs and opening the search move nothing and don't flicker (A-013 F74).
// Usage: node e2e/mock-rules.cjs <folder for screenshots>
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
    await p.waitForTimeout(700);
  };
  await nav('Rules');
  await p.waitForSelector('.sd-rules__heading');
  // The title at the display step, as Plugins'.
  const ruleTitle = await css(p.locator('.sd-rules__heading'), 'fontSize');
  await nav('Plugins');
  const pluginTitle = await css(p.locator('.sd-plugins__heading').first(), 'fontSize');
  ok(ruleTitle === pluginTitle, `the title is the display step, as Plugins’ (${ruleTitle})`);
  await nav('Rules');

  // The toolbar: ghost icon buttons and the primary "New …".
  const bar = p.locator('.sd-rules-actions');
  ok((await bar.locator('.sd-btn--ghost.sd-btn--icon').count()) >= 3, 'search, filter and sort are ghost icon buttons');
  ok((await bar.locator('.sd-btn--primary', { hasText: /^New (task|rule)/ }).count()) === 1, '“New task” is the primary button');
  await bar.locator('.sd-btn--primary').click();
  await p.waitForTimeout(300);
  ok((await bar.locator('.sd-btn--primary[data-open]').count()) === 1, 'its menu opens from it');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${S}/mock-rules.png` });

  // Switching tabs: the new tab fades in once, with no frame of the old one back at full strength, and filter and sort
  // fold away on Templates rather than popping out (A-013 F74).
  const watch = () =>
    p.evaluate(
      () =>
        new Promise((done) => {
          const out = [];
          const t0 = performance.now();
          const f = () => {
            const panel = document.querySelector('.sd-rules__panel');
            out.push({ tab: panel?.getAttribute('aria-labelledby'), o: panel ? +getComputedStyle(panel).opacity : -1 });
            if (performance.now() - t0 < 450) requestAnimationFrame(f);
            else done(out);
          };
          requestAnimationFrame(f);
        }),
    );
  let frames = watch();
  await p.getByRole('tab', { name: 'Templates' }).click();
  frames = await frames;
  const after = frames.filter((f) => /templates/.test(f.tab ?? ''));
  ok(frames.every((f) => f.o >= 0) && after.length > 0, 'a panel is always there while the tab changes');
  ok(after.length > 0 && after[0].o < 0.5, `the new tab starts faded (${after[0]?.o.toFixed(2)})`);
  ok(
    after.every((f, k) => k === 0 || f.o >= after[k - 1].o - 0.001),
    'and only grows clearer, with no flash',
  );
  const first = frames.findIndex((f) => /templates/.test(f.tab ?? ''));
  ok(
    frames.slice(0, first).every((f) => f.o === 1) && frames.slice(first).every((f) => /templates/.test(f.tab ?? '')),
    'the old tab stays as it is until the new one replaces it, with no fade out first',
  );
  await p.waitForTimeout(400);
  const gone = await bar.locator('.sd-rules-actions__tool[data-gone]').count();
  ok(gone === 2, `on Templates, filter and sort have folded away (${gone})`);
  ok(
    (await bar.locator('.sd-rules-actions__tool[data-gone]').evaluateAll((els) => els.every((e) => e.inert && e.getBoundingClientRect().width < 1))) === true,
    'out of reach and taking no room',
  );
  await p.getByRole('tab', { name: 'Yours' }).click();
  await p.waitForTimeout(400);
  ok((await bar.locator('.sd-rules-actions__tool[data-gone]').count()) === 0, 'on Yours they are back');

  // Opening the search: its first frame is the button as it was (size, place, colour), so nothing jumps.
  const tool = bar.locator('.sd-rules-actions__tool').first();
  await tool.hover();
  await p.waitForTimeout(300);
  const before = await tool.evaluate((e) => {
    const r = e.getBoundingClientRect();
    const g = e.querySelector('svg').getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, gx: g.x, gy: g.y, gw: g.width, bg: getComputedStyle(e).backgroundColor, ink: getComputedStyle(e).color };
  });
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Animation.enable');
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
  await tool.click();
  await p.waitForTimeout(120);
  const start = await p.locator('.sd-search').evaluate((e) => {
    const r = e.getBoundingClientRect();
    const g = e.querySelector('.sd-search__icon svg').getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, gx: g.x, gy: g.y, gw: g.width, bg: getComputedStyle(e).backgroundColor, ink: getComputedStyle(e).color };
  });
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 });
  const near = (a, b) => Math.abs(a - b) < 0.6;
  ok(near(start.x, before.x) && near(start.y, before.y) && near(start.w, before.w) && near(start.h, before.h), 'the search bar starts as the button’s square');
  ok(near(start.gx, before.gx) && near(start.gy, before.gy) && near(start.gw, before.gw), 'with the magnifier where it was, at its size');
  // The same colour can be written two ways (srgb, or oklab mid-transition): compare the pixels a canvas paints.
  const rgba = (c) =>
    p.evaluate((c) => {
      const x = document.createElement('canvas').getContext('2d');
      x.fillStyle = c;
      x.fillRect(0, 0, 1, 1);
      return [...x.getImageData(0, 0, 1, 1).data];
    }, c);
  const same = (a, b) => a.every((v, k) => Math.abs(v - b[k]) <= 2);
  ok(same(await rgba(start.bg), await rgba(before.bg)) && start.ink === before.ink, `in the button’s hover tint and ink (${start.bg})`);
  await p.waitForTimeout(500);
  const open = await p.locator('.sd-search').evaluate((e) => {
    const next = e.nextElementSibling.getBoundingClientRect();
    return { h: e.getBoundingClientRect().height, gap: next.x - e.getBoundingClientRect().right };
  });
  ok(near(open.h, before.h), 'open, it is still the button’s height');
  ok(open.gap >= 7, `and leaves room before the filter button (${open.gap.toFixed(1)}px)`);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(400);

  // A rule's page.
  await p.locator('[class*=rule-card]').first().click();
  await p.waitForSelector('.sd-rule-page__column');
  ok((await p.locator('.sd-rule-page .sd-btn--primary', { hasText: 'Run now' }).count()) === 1, '“Run now” is the primary button');
  ok((await p.locator('.sd-rule-page .sd-switch--md').count()) === 1, 'its on and off is the larger switch');
  await p.screenshot({ path: `${S}/mock-rule.png` });

  // The editor.
  await p.locator('.sd-rule-side__block--edit').first().click();
  await p.waitForSelector('.sd-rule-form');
  ok((await p.locator('.sd-rule-form input.sd-input').count()) >= 1, 'the name is the system’s field');
  ok((await p.locator('.sd-rule-form .sd-select').count()) >= 1, 'the choices are the system’s dropdowns');
  ok((await p.locator('.sd-btn--primary', { hasText: /^Save/ }).count()) === 1, '“Save” is the primary button');
  await p.locator('.sd-rule-form .sd-select').first().click();
  await p.waitForTimeout(300);
  ok((await p.getByRole('menu').count()) === 1, 'a dropdown opens the app’s own menu');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(200);
  await p.screenshot({ path: `${S}/mock-rule-editor.png` });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(400);

  // Projects shares the toolbar.
  await nav('Projects');
  ok((await p.locator('.sd-rules-actions .sd-btn--primary', { hasText: 'New project' }).count()) === 1, 'Projects’ “New project” is the same primary button');
  ok((await p.locator('.sd-rules-actions .sd-btn--ghost.sd-btn--icon').count()) >= 1, 'and its tools the same icon buttons');
  console.log('errors', JSON.stringify(errs));
  ok(errs.length === 0, 'no errors on the page');
  await b.close();
})();
