// Boards and the search (⌘K) against the real search-loop backend: see README.md beside this file.
// A board's record is in the workspace; what's on it is saved whole to /app/boards at regular points and when it's
// left (search-loop A-040). Its prompt goes to the three helpers at /app/board-agents (A-048), which the harness
// answers with made-up models: "find …" is a search, a question is asked, anything else is a change. The search
// looks in what the person's records say at /app/search (A-035).
// Usage: node live-boards.cjs <folder for screenshots>
const BACK = process.env.BACKEND_URL ?? 'http://127.0.0.1:8765'; // the desktop stand-in serves the app and /app from one address
const { chromium } = require('playwright');
const S = process.argv[2] ?? '.';
const APP = process.env.APP_URL ?? 'http://localhost:4173/';
const API = process.env.API_URL ?? BACK + '/app';
const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
  const errs = [], reqs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errs.push(m.text()));
  p.on('request', (r) => /\/app\/(boards|board-agents|search|feed-search)/.test(r.url()) && reqs.push({ method: r.method(), url: new URL(r.url()), body: r.postData() ?? '' }));
  const api = (path, init) => p.evaluate(async ([u, i]) => { const r = await fetch(u, { ...i, signal: AbortSignal.timeout(20000) }); return { status: r.status, body: await r.json().catch(() => null) }; }, [`${API}${path}`, init ?? {}]);
  const since = (n, re, method) => reqs.slice(n).filter((r) => re.test(r.url.pathname) && (!method || r.method === method));
  const prompt = async (words) => {
    // The prompt shows on "/" (or as the pointer nears the bottom).
    const box = p.locator('.sd-board-prompt textarea');
    await p.keyboard.press('/');
    await box.waitFor({ state: 'visible' });
    await box.fill(words);
    await box.press('Enter');
  };

  await p.goto(APP);
  await p.waitForTimeout(600);

  // 1. a new board: its record goes to the workspace; nothing is saved of it until there's something on it
  await p.locator('.sd-row', { hasText: 'Boards' }).first().click();
  await p.waitForTimeout(600);
  ok(reqs.some((r) => r.method === 'GET' && r.url.pathname === '/app/boards'), 'the Boards page reads the saved boards (GET /app/boards)');
  await p.locator('.sd-rules-actions__new').click();
  await p.getByRole('menuitem', { name: /Empty board/ }).click();
  await p.waitForSelector('.sd-board-tools', { timeout: 10000 });
  const id = reqs.filter((r) => /^\/app\/boards\/brd_/.test(r.url.pathname)).at(-1)?.url.pathname.split('/').pop();
  ok(id && (await api(`/boards/${id}`)).status === 404, `a new board has nothing saved yet (${id})`);

  // 2. something on it, saved whole when the board is left
  const box = await p.locator('.sd-board').first().boundingBox();
  await p.keyboard.press('t');
  await p.mouse.click(box.x + 400, box.y + 300);
  await p.keyboard.type('Try this at the weekend');
  await p.keyboard.press('Escape');
  await p.keyboard.press('r');
  await p.mouse.move(box.x + 700, box.y + 250);
  await p.mouse.down();
  await p.mouse.move(box.x + 850, box.y + 380, { steps: 5 });
  await p.mouse.up();
  await p.keyboard.press('Escape');
  await p.waitForTimeout(400);
  ok(since(0, /^\/app\/boards\/brd_/, 'PUT').length === 0, 'a change isn’t sent on its own');

  // 3. a question: the router, then the ask helper; its answer cites what it's about
  let n = reqs.length;
  await prompt('what is this?');
  await p.waitForSelector('.sd-board-agent[data-kind="answer"] .sd-board-agent__text', { timeout: 15000 });
  ok(since(n, /\/board-agents\/route$/).length === 1 && since(n, /\/board-agents\/ask$/).length === 1, 'a question goes to the router, then the ask helper');
  const asked = JSON.parse(since(n, /\/board-agents\/ask$/)[0].body);
  ok(asked.reading.items.length === 2, `the board's reading goes with it (${asked.reading.items.length} things)`);
  ok(/first thing on your board/.test(await p.locator('.sd-board-agent__text').innerText()), 'the answer is shown');
  ok((await p.locator('.sd-board-agent__cite').count()) === 1, 'with what it’s about');
  await p.screenshot({ path: `${S}/live-boards-ask.png` });
  await p.locator('.sd-board-agent[data-kind="answer"]').getByRole('button', { name: 'Close' }).click();
  await p.waitForSelector('.sd-board-agent[data-kind="answer"]', { state: 'detached' });

  // 3b. a helper's refusal (its daily cap: 429 with a line) is shown in the server's words
  // (not on the Electron window: Playwright cannot put a made-up reply in place of one on a custom address)
  if (!process.env.CHECK_NO_FULFIL) {
    await p.route('**/app/board-agents/ask', (r) => r.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: 'That’s all the questions for today.' }) }));
    await prompt('what else is here?');
    const refused = p.locator('.sd-board-prompt [role="alert"]');
    await refused.waitFor({ timeout: 15000 });
    ok(/That’s all the questions for today\./.test(await refused.innerText()), 'a helper’s refusal is shown in its words');
    await p.unroute('**/app/board-agents/ask');
  }
  await p.keyboard.press('Escape');

  // 4. a change: the change helper's proposal, accepted
  n = reqs.length;
  await prompt('put these in a frame');
  await p.waitForSelector('.sd-board-agent[data-kind="proposal"] .sd-board-agent__steps', { timeout: 15000 });
  ok(since(n, /\/board-agents\/propose$/).length === 1, 'a change goes to the change helper');
  ok(/Frames the first two/.test(await p.locator('.sd-board-agent[data-kind="proposal"]').innerText()), 'its proposal is shown');
  await p.screenshot({ path: `${S}/live-boards-change.png` });
  await p.locator('.sd-board-agent[data-kind="proposal"] .sd-board-agent__button[data-primary]').click();
  await p.waitForSelector('.sd-board-agent[data-kind="proposal"]', { state: 'detached' });

  // 4b. a change that doesn't start with a verb: the router's to tell, and a tie is drawn once accepted
  n = reqs.length;
  await prompt('help me tie these two together');
  await p.waitForSelector('.sd-board-agent[data-kind="proposal"] .sd-board-agent__steps', { timeout: 15000 });
  ok(since(n, /\/board-agents\/route$/).length === 1 && since(n, /\/board-agents\/propose$/).length === 1, 'asked in a sentence, a tie still goes to the change helper');
  ok(/Ties the first two/.test(await p.locator('.sd-board-agent[data-kind="proposal"]').innerText()), 'the tie is proposed');
  await p.locator('.sd-board-agent[data-kind="proposal"] .sd-board-agent__button[data-primary]').click();
  await p.waitForSelector('.sd-board-agent[data-kind="proposal"]', { state: 'detached' });
  await p.screenshot({ path: `${S}/live-boards-tie.png` });

  // 4c. A-055 and A-056: a change to what is there, adjusted by a follow-up before it's accepted
  const proposed = p.locator('.sd-board-agent[data-kind="proposal"]');
  const accept = async () => {
    await proposed.locator('.sd-board-agent__button[data-primary]').click();
    await proposed.waitFor({ state: 'detached' });
  };
  const local = () => p.evaluate((bid) => {
    for (let i = 0; i < localStorage.length; i++) {
      const v = localStorage.getItem(localStorage.key(i));
      if (!v || !v.includes(bid)) continue;
      try {
        const o = JSON.parse(v);
        const doc = o[bid] ?? (o.boards && o.boards[bid]) ?? (o.id === bid ? o : null);
        if (doc && Array.isArray(doc.elements)) return doc;
      } catch {}
    }
    return null;
  }, id);
  n = reqs.length;
  await prompt('rename the frame to Later');
  await proposed.locator('.sd-board-agent__steps').waitFor({ timeout: 15000 });
  ok(/Rename the frame “Together” to “Later”/.test(await proposed.innerText()), 'a rename is proposed, old name beside new');
  ok(await proposed.getByRole('button', { name: 'Add a follow-up' }).count() === 1, 'the proposal offers a follow-up');
  await proposed.getByRole('button', { name: 'Add a follow-up' }).click();
  await p.keyboard.type('keep that but call it Night');
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => /to “Night”/.test(document.querySelector('.sd-board-agent[data-kind="proposal"]')?.textContent ?? ''), null, { timeout: 15000 });
  const follow = since(n, /\/board-agents\/propose$/);
  ok(follow.length === 2 && since(n, /\/board-agents\/route$/).length === 1, 'the follow-up goes straight to the change helper (no router)');
  const sent = JSON.parse(follow[1].body);
  ok(sent.earlier && sent.earlier.steps[0].do === 'rename' && sent.earlier.steps[0].name === 'Later' && /^e\d+$/.test(sent.earlier.steps[0].item), 'with the proposal on screen, by its refs');
  await accept();
  let doc = await local();
  ok(doc && doc.elements.some((e) => e.kind === 'frame' && e.name === 'Night'), `accepted, the frame is called Night on the board (${doc ? doc.elements.filter((e) => e.kind === 'frame').map((e) => e.name) : 'no copy read'})`);

  // 4d. a note rewritten and recoloured; undone in one step
  await prompt('rewrite the note');
  await proposed.locator('.sd-board-agent__steps').waitFor({ timeout: 15000 });
  ok(/Rewrite “Try this at the weekend” as “Try this on Sunday”/.test(await proposed.innerText()), 'a rewrite shows the old words beside the new');
  await accept();
  doc = await local();
  const note = doc && doc.elements.find((e) => e.kind === 'text');
  ok(note && note.text === 'Try this on Sunday' && note.style && note.style.fill === '#d5eddf', `accepted, the note says the new words in the new colour (${note ? note.text : '-'})`);
  await p.keyboard.press('Control+z');
  await p.waitForTimeout(300);
  doc = await local();
  ok(doc && doc.elements.find((e) => e.kind === 'text').text === 'Try this at the weekend', 'one undo takes the whole proposal back');

  // 4e. a tie undone, and a frame removed with what it holds: shown first, gone once accepted, back on undo
  await prompt('untie these');
  await proposed.locator('.sd-board-agent__steps').waitFor({ timeout: 15000 });
  ok(/Undo 1 tie/.test(await proposed.innerText()), 'undoing a tie is proposed');
  await accept();
  doc = await local();
  ok(doc && doc.links.length === 0, 'accepted, the tie is gone');
  await p.keyboard.press('Control+z');
  await p.waitForTimeout(300);
  doc = await local();
  ok(doc && doc.links.length === 1, 'and back on undo');
  await prompt('delete the frame');
  const no = p.locator('.sd-board-prompt [role="alert"]');
  await no.waitFor({ timeout: 15000 });
  ok(/does not clear a board/.test(await no.innerText()), 'a removal that would take everything is refused in the server’s words');
  await p.keyboard.press('Escape');
  await prompt('delete the note');
  await proposed.locator('.sd-board-agent__steps').waitFor({ timeout: 15000 });
  ok(/Remove “Try this at the weekend”/.test(await proposed.innerText()), 'a removal names what goes');
  ok(await p.locator('.sd-board-proposed[data-mark="removed"]').count() === 1 && await p.locator('.sd-board-el').count() === 3, 'what would go is still on the board, marked');
  doc = await local();
  ok(doc && doc.elements.length === 3, 'nothing is removed before the yes');
  await p.screenshot({ path: `${S}/live-boards-remove.png` });
  await proposed.getByRole('button', { name: 'Dismiss', exact: true }).click();
  await proposed.waitFor({ state: 'detached' });
  doc = await local();
  ok(doc && doc.elements.length === 3, 'dismissed, nothing changed');
  await prompt('delete the note');
  await proposed.locator('.sd-board-agent__steps').waitFor({ timeout: 15000 });
  await accept();
  doc = await local();
  ok(doc && doc.elements.length === 2 && !doc.elements.some((e) => e.kind === 'text') && doc.links.length === 0, `accepted, the note and its tie are gone (${doc ? doc.elements.length : '-'} things left)`);
  await p.keyboard.press('Control+z');
  await p.waitForTimeout(300);
  doc = await local();
  ok(doc && doc.elements.length === 3 && doc.links.length === 1, 'and back, tie and all, on undo');

  // 5. a search from the board goes where the feed's searches go
  n = reqs.length;
  await prompt('find watercolor');
  await p.waitForSelector('.sd-board-results', { timeout: 20000 });
  ok(since(n, /\/feed-search$/, 'POST').length >= 1, 'a search goes to the feed search');
  ok(/watercolor/.test(await p.locator('.sd-board-results__query').innerText()), 'its results are shown for the words the router kept');
  await p.screenshot({ path: `${S}/live-boards-search.png` });
  await p.keyboard.press('Escape');

  // 6. left: saved whole, as it is
  n = reqs.length;
  await p.locator('.sd-row', { hasText: 'Boards' }).first().click();
  await p.waitForTimeout(1500);
  const put = since(n, new RegExp(`/app/boards/${id}$`), 'PUT');
  ok(put.length === 1, 'leaving the board saves it once (PUT)');
  const kept = (await api(`/boards/${id}`)).body?.board;
  const kinds = (kept?.elements ?? []).map((e) => e.kind).sort().join(',');
  ok(kept && kept.elements.length === 3, `the server keeps what's on it (${kinds})`);
  ok((kept?.links ?? []).some((l) => l.label === 'goes with'), `the tie that was accepted is kept (${(kept?.links ?? []).length} ties)`);

  // 7. on a device that has none of it: opened from the server's copy
  await p.evaluate(() => localStorage.removeItem('sd.boards.server.v1'));
  await p.reload();
  await p.waitForTimeout(800);
  await p.locator('.sd-row', { hasText: 'Untitled board' }).first().click();
  await p.waitForSelector('.sd-board-tools', { timeout: 10000 });
  await p.waitForTimeout(600);
  ok((await p.locator('.sd-board').innerText()).includes('Try this at the weekend'), 'a device with nothing kept opens it from the server');

  // 8. the search (⌘K) asks the backend for what records say, not their titles
  const title = `Paint picks ${Date.now() % 100000}`;
  const made = await api('/rules', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: `rule_s${Date.now()}`, kind: 'rule', title, text: 'send me watercolor ideas', when: { type: 'random', perWeek: 3 }, projectId: null }) });
  ok(made.status === 200, 'a rule to find (made directly)');
  // Started at once: while a rule made on the Rules page waits for its YES, the backend skips the chat core for
  // every chat and search (docs/12-app-backend.md › 8, X-B1).
  await api(`/rules/${made.body.rule.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'active', previewSeen: true }) });
  await p.reload();
  await p.waitForTimeout(800);
  n = reqs.length;
  await p.keyboard.press(process.platform === 'darwin' ? 'Meta+k' : 'Control+k');
  await p.waitForSelector('.sd-finder__field', { timeout: 5000 });
  await p.keyboard.type('ideas');
  await p.waitForTimeout(1500);
  const asks = since(n, /^\/app\/search$/, 'GET');
  ok(asks.length >= 1 && asks.at(-1).url.searchParams.get('q') === 'ideas', 'it asks /app/search for the words');
  const row = p.locator('.sd-finder__row', { hasText: title });
  ok((await row.count()) === 1 && /watercolor ideas/.test(await row.innerText()), 'a rule found by its words is listed, with them');
  await p.screenshot({ path: `${S}/live-boards-finder.png` });
  await p.keyboard.press('Escape');

  // 9. the New page's cards are the person's latest boards; "View all" opens the Boards page
  const chats = (await api('/workspace')).body?.chats ?? [];
  const latest = chats.filter((c) => c.kind === 'board').sort((a, c) => c.updatedAt.localeCompare(a.updatedAt)).slice(0, 2).map((c) => c.title);
  await p.reload();
  await p.waitForTimeout(800);
  const cards = await p.locator('.sd-recent-sessions .sd-session-card__title').allInnerTexts();
  ok(cards.join('|') === latest.join('|'), `the recent boards are the latest two (${cards.join(', ')})`);
  const card = p.locator('.sd-recent-sessions .sd-session-card', { hasText: 'Untitled board' }).first();
  if (await card.count()) {
    await card.click();
    await p.waitForSelector('.sd-board-tools', { timeout: 10000 });
    ok(true, 'a board’s card opens the board');
  }
  await p.locator('.sd-row', { hasText: 'New' }).first().click().catch(() => {});
  await p.reload();
  await p.waitForTimeout(800);
  await p.locator('.sd-recent-sessions__view-all').click();
  await p.waitForSelector('.sd-rules-actions__new', { timeout: 5000 });
  ok(true, '“View all” opens the Boards page');

  ok(errs.length === 0, `no errors (${errs.join(' | ')})`);
  await b.close();
})();
