# 12 · The app and its backend

How each page of the app (MVP 2, `app/`) reaches the backend: what the page calls, the shapes, the setting that switches it on, what the backend on `experiments/search-loop` serves today, whether that works, and what must change on either side.

The backend lists what it has that the app can't use yet in search-loop A-037. This doc goes the other way: it starts from the app's pages and covers both sides. Read A-037 again before each page: rows are added there as the backend is built.

**Status:** a working record, filled in page by page, most important first. It changes no contract. Where a page needs a contract change, it names the amendment. What waits on a decision about the app's screens is listed in [A-013](amendments.md) (F1, F2…), page by page.

## The pages, in the order they're checked

| # | Page | State | Section |
| --- | --- | --- | --- |
| 1 | Chat (the New page, a chat, ratings, kept turns) | Checked live against the backend (fake model) on 3 Dec | [Chat](#1-chat) |
| 2 | Self-scroll (feed search, scroll sessions, card ratings) | Checked live against the backend (fake model) on 3 Dec | [Self-scroll](#2-self-scroll) |
| 3 | Workspace and personal context (projects, chats, files, the context page) | Checked live against the backend (fake model) on 3 Dec | [Workspace](#3-workspace-and-personal-context) |
| 4 | Plugins and imports (the two sources, an export sent and brought in) | Checked live against the backend (a made-up import job) on 3 Dec | [Plugins](#4-plugins-and-imports) |
| 5 | History (sessions, digests) | Checked live against the backend (made-up sessions and digest model) on 3 Dec | [History](#5-history) |
| 6 | Tracker (app-branch A-012, accepted; search-loop A-046, plan B5) | Checked live against the backend (the made-up library) on 3 Dec | [Tracker](#6-tracker) |
| 7 | Rules (search-loop A-035, A-036, A-044) | Checked live against the backend (made-up interpreter and composer) on 3 Dec | [Rules](#7-rules) |
| 8 | Search (⌘K), boards (search-loop A-040, A-048), and what spans the app (status, sign-in) | Checked live against the backend (made-up board helpers) on 3 Dec | [Search and boards](#8-search-boards-and-what-spans-the-app) |
| 9 | Demo accounts (three made-up people, A-013 F52 to F56) | Exported and loaded with `npm run demo:export` / `demo:seed`; not yet run against a live backend | [Demo accounts](#9-demo-accounts) |

## Running the two together

The backend is `experiments/mvp/` on `experiments/search-loop`. Its app routes are off unless `MVP_APP_API=1`. They answer one person, named by `MVP_APP_HANDLE`, and only pages on `MVP_APP_ORIGINS`. That defaults to the app's dev and preview addresses on ports 5173 and 4173, so an app served on any other port is refused with 403.

```bash
MVP_APP_API=1 MVP_APP_HANDLE=<a handle of people.json> MVP_BRAIN=1 MVP_SMART=1 python -m mvp.bot --channel web
```

The app reads each store's address from a `VITE_*` setting at build time (`app/src/backend.ts`). A store with no address stays on the device.

```bash
B=http://127.0.0.1:8765
VITE_CHAT_URL=$B/app/chat
VITE_FEEDBACK_URL=$B/app/feedback
VITE_FEED_SEARCH_URL=$B/app/feed-search
VITE_SUGGESTION_FEEDBACK_URL=$B/app/suggestion-feedback
VITE_WORKSPACE_URL=$B/app/workspace
VITE_CONTEXT_URL=$B/app/context
VITE_PLUGINS_URL=$B/app
VITE_HISTORY_URL=$B/app/history
VITE_TRACKER_URL=$B/app/tracker
VITE_RULES_URL=$B/app
VITE_SEARCH_URL=$B/app/search
VITE_BOARDS_URL=$B/app/boards
VITE_BOARD_ROUTER_URL=$B/app/board-agents/route
VITE_BOARD_ASK_URL=$B/app/board-agents/ask
VITE_BOARD_CHANGE_URL=$B/app/board-agents/propose
```

**Checking the app against the real backend with no keys:** `app/e2e/backend/` holds a harness that runs the backend's app routes with its own test fixtures: a made-up library and a fake model that searches, then answers. It also holds browser checks that drive the built app against it. Its README gives the steps. Nothing in it reads real data.

## What every page shares

| Thing | What the backend does | What the app does |
| --- | --- | --- |
| **Refusals** | A JSON body `{"error": "<a sentence for the person>"}` with a 4xx or 5xx status. | Every HTTP store shows those words (`app/src/http.ts`: `serverReason`, `ensureOk`, `ServerError` with its status). A bare "The server answered N." only when no words came. |
| **Who may ask** | A page of `MVP_APP_ORIGINS` only, sending JSON. The server's own address only (127.0.0.1). | Sends `Content-Type: application/json` and no credentials. |
| **Who it answers for** | One person (`MVP_APP_HANDLE`) until sign-in (search-loop plan step 7). | Sends no identity. |
| **One request at a time** | A person's second request waits behind the first, up to 120 s, then fails. | Each page must cancel an older request it no longer needs (a newer search, a stopped chat). Today only the browser side is aborted (see Chat). |
| **Ids** | Ids are the app's own, `[A-Za-z0-9_-]{1,80}`. | Makes `chat_…`, `turn_…`, `change_…` ids with `crypto.randomUUID()`, which fit. |
| **Live events** | Server-sent events at `{store}/events` for the workspace, history, rules, plugins and context (mvp75). At most 24 streams at once. | Each store listens only with its `VITE_*_LIVE=1`, on one stream however many parts of the page listen. A browser keeps six connections to a server, so five streams leave one for every other request (R-B3). |
| **Headers** | CORS allows `Content-Type`, `Accept` and `Idempotency-Key`. | Sends only those. Sign-in will need `Authorization` added to the allowed list. |

## 1. Chat

The New page's prompt box, a chat's follow-ups, an answer's footer (thumbs), and a chat reopened from the sidebar.

### What the app calls

| Call | App code | Setting | Backend | Checked |
| --- | --- | --- | --- | --- |
| `POST {chat}` with a ChatRequest; the answer as server-sent `ResponseEvent`s | `chat/transports.ts` › `createHttpTransport` | `VITE_CHAT_URL` = `…/app/chat` | `channels/app.py` › `_chat` | Live |
| `POST {feedback}` with a FeedbackRequest | `chat/transports.ts` › `createHttpFeedback` | `VITE_FEEDBACK_URL` = `…/app/feedback` | `app_rate_answer` | Live |
| `GET {messages}/chats/{id}/turns` → `{turns, running}` | `chat/messages.ts` › `loadKept` | `VITE_MESSAGES_URL`, else the workspace's | `_ws` › `turns` | Live |
| `PUT {messages}/chats/{id}/turns/{turnId}` with a StoredTurn | `chat/messages.ts` › `save` | as above | `service.turn_put` | Live |
| `DELETE {messages}/chats/{id}/turns` | `chat/messages.ts` › `remove` | as above | `service.turns_delete` | Read |

**ChatRequest** (`chat/protocol.ts`): `{chatId, prompt, options: {projectId, model, effort, permission}}`.
- `chatId`: the app makes it before it sends, and sends `chat.create` to the workspace at the same time.
- `prompt`: at most 8,000 characters (`CHAT_PROMPT_MAX`).
- `history`: no longer sent. The server keeps each chat's own thread and never read it (search-loop A-028); it only counted against the body's size.

**ResponseEvent**, in the order the backend sends them:

| Event | What it carries |
| --- | --- |
| `chat` | The chat's id (and a title, which the app doesn't need, since it names the chat itself) |
| `status` | `run` "Thinking", then each step line as `s1`, `s2`… (each closed when the next starts), and finally `run` "Finished" with its seconds |
| `response` | The answer's id: `r<run>` for the chat core's answers, `n<hex>` for a line of code's (A-039) |
| `text`, `paragraph`, `cite` | The checked answer, all at once. A paragraph may hold single line breaks |
| `media` | The answer's cards |
| `done` | The end |

**After a refusal:**
- *Before the stream starts:* JSON `{error}` with 400, 403, 413, 415 or 503.
- *After it starts:* an `error` event and no `done`.
- *Keep-alive:* comment lines (`: ping`) every 10 s, which the app skips.

**Kept turns:**
- The app keeps each finished, stopped or failed turn (`PUT`).
- The server also keeps its own finished copy (`srv_…`), paired with the app's by `responseId`, else by the prompt.
- A stopped or failed copy from the app gives way to the server's finished answer (A-039).
- `running` lists the turns still being answered: `{prompt, at, state: running | waiting, steps}`.

### Is it right?

Checked in a browser against the real routes with the backend's fake model (`app/e2e/backend/live-chat.cjs`, 16 checks). These work:
- the answer, its chip and its card;
- the options as sent;
- the turn kept with a `PUT`;
- a rating that names `r…` and stays lit;
- a reload, then the chat reopened from the server with its rating;
- a chat left while a slow answer ran and reopened mid-answer: drawn as under way from `running`, then its answer arrived with no reload.

Read, not run:
- a 413 for a message over 8,000 characters;
- the server's answer replacing a stopped turn;
- a code line's `n…` rating.

### What the backend should change

| # | Change | Why | Size |
| --- | --- | --- | --- |
| C-B1 | **Cancel a turn.** Stop the turn when its stream closes, or add `POST /app/chat/{chatId}/cancel`. | A new prompt in the app stops the answer still arriving, and leaving a chat stops it too. The server keeps answering the old turn. Its next turn waits up to 120 s behind it, then fails with "No answer came back in time". Today a quick follow-up can fail that way. | Medium (the handler runs the turn on another thread) |
| C-B2 | **Know every model the picker offers, or say which it knows.** The table knows `haiku-5.5`, `sonnet-5.5`, `opus-5.5`; the app also offers `fable-5.2`, `opus-5`, `sonnet-5`, which quietly run the default. Add `fable-5.2` → `claude-fable-5-2`. Better: list `models` and `efforts` in `GET /app/status`, so the app offers only those. | The picker would say a model that isn't used. | Small |
| C-B3 | **Read a project's instructions, files and memory switch** (search-loop plan B6). Built since, behind `MVP_APP_PROJECTS=1` (search-loop A-041, proposed); the app's side is in section 3. | The app's "Set project instructions" says they work in every session of the project. They're kept, not read. | Needs a prompt change and an eval |
| C-B4 | **Bring the chat body's cap back down** (`CHAT_BODY`, 20 MB). | It was raised only because the app sent `history`. The app no longer does. 1 MB is plenty. | Small |
| C-B5 | **Send `integration` on a step line that used a connector** (search-loop F12). | The answer's footer counts "N integrations" from it. | Small |
| C-B6 | **An event for a rule waiting for a YES, and one for a context change, in the stream** (A-013 F2, F3). The app reads these shapes now: `{"type": "context", "changes": [{"action": "added" \| "changed" \| "removed" \| "suggested", "text": "…", "lineId": "ln_…"}]}` (what `NotesPort.apply` and `remember` return today, with the line's id) and `{"type": "rule.confirm", "rule": {"id": "rul_…", "title": "…", "preview": "…"}}`, with the preview the Rules page shows. Send them after the answer's blocks, before `done`; the app draws them under the answer whatever their order. Keep them with the turn (`notes`, `confirm` on the kept turn). The card's "Start" sends `status: "active"` for the rule through the rules route (section 7): take that as the person's YES, as a typed one is now. | The app shows a note under the answer, with Undo for an added line, and a card with "Start" and "Not now". Until then the backend's line about the change is a paragraph of the answer. | Small per event |
| C-B7 | **Allow `Authorization` in CORS** at sign-in. | The browser won't send it otherwise. | Small, with step 7 |
| C-B8 | **Check an answer while it streams** (later; A-013 F7). | The answer comes whole after code's check, so the app shows it a paragraph and a card at a time (`REVEAL` in `backend.ts`). Once text can be checked as it's written, the app goes back to word by word. | Large (the check works on the whole answer) |
| C-B9 | **Mark a personal source that is the person's own words**: `{"kind": "personal", "title": "…", "verbatim": true}` when a sentence rests on a line they stated (`by: "you"` in `NotesPort.lines`). | The chip then reads "Your words" (A-013 F17). | Small |
| C-B10 | **The web lookup consent, for the app**: read it, and set it when the person agrees. Today only the test page has it (A-028). | Asked once, the first time "Include results outside my watches and saves" is turned on, and changed later in settings (A-013 F4). | Small |
| C-B11 | **Settings for the app**: the privacy level, the taste record and links-only answers, read and set (A-025, A-026). | The settings pop-up, opened from the profile at the foot of the sidebar (A-013 F5). | Small per setting |
| C-B12 | **The daily spend cap at $20** while testing and demoing, and **a usage endpoint**: spent today, the cap, and spend by day (search-loop B10). | Keep the one line in the chat when the cap is reached; the usage view goes in settings (A-013 F6). | Small |
| C-B13 | **A permission request in the stream**: when an agent in a chat wants to perform an action the person hasn't always allowed (YouTube's unsubscribe, an email), a `permission` event with the action's id, what it would do in a line, and an id to answer; the turn waits; `POST …/permissions/{id}` with `allow`, `allow_always` or `deny`. | A-013 F22: an action asked for in a chat is asked there, in the same words as the plugin's Permissions tab. The app builds the card once the shape is agreed. | Medium |
| C-B14 | **Say what kind of step a line is** (`{"type": "status", "id": "s2", "kind": "draft" \| "source" \| "tool", …}`). | A finished answer folds its steps under "Finished", and leaves out the steps about checking drafts (A-013 F49). The app matches the word "draft" until then. | Small |
| C-B15 | **The account's sessions**, with sign-in (search-loop plan step 7): `GET /app/account/sessions` → each `{id, device, location, signedInAt, lastActiveAt, current}` (location a city and country from the address at sign-in), and `POST /app/account/sessions/logout-all`. | Settings › Account › Where you're logged in lists every device with its location and when it signed in, and "Log out of all devices" beside its title works (A-013 F67). Until then the app shows only this device, from the browser: its name, a city from its time zone, and when it first opened the app. | Small, with step 7 |

### Events and fields added after this list (16 Dec)

Their full record is A-037 in `amendments.md`. Each is sent only with its switch on.

| What | Shape | Switch | From |
| --- | --- | --- | --- |
| A task the answer offers | `{"type": "task.offer", "offer": {"kind", "label", "about", "draft": {"title", "text", "when", "until"?}}}`, after the answer's blocks | `MVP_BRAIN_SUGGEST=1` | A-058, accepted 16 Dec |
| A task's last day | `until` (a day, `YYYY-MM-DD`) on a task of `POST` and `PATCH /app/rules`; the task ends after it | `MVP_BRAIN_SUGGEST=1` | A-058 |
| An offer to allow web search | `{"type": "web.offer", "offer": {"label", "detail"}}`, after the answer's blocks | `MVP_WEB_OFFER=1` | A-062 |
| Whether their yes names the open web | `web.open` in `GET /app/settings` | none | A-062 |

### What the app changed (3 Dec)

| A-037 row | Now |
| --- | --- |
| Manual is the server's default | The pickers start at Sonnet 5.5, Medium, Manual (`main.tsx`) |
| Picker wording | Manual: "Asks before starting a rule this chat sets up." Auto: "Starts the rules this chat sets up without asking." That's all the server does with it |
| `history` not read | Not sent (`chat/protocol.ts`, `useChat.ts`) |
| 8,000-character limit | The prompt box counts near the limit and won't send over it. A search box stops at the feed's 2,000 (`PromptBox` `maxLength`) |
| The server's words on a refusal | Every HTTP store (`http.ts`). A chat over its cap now shows its words in a toast, not only the log |
| Hide the thumbs with no id | Thumbs show only under a finished answer, and every finished answer has an id (A-039). A failed turn shows its error instead |
| A find from outside the history | `MediaPreview.outside`. The backend's "Not from your history" in `siteName` is read as it, so the corner names the site and the card says "Not from your history" under its title |
| A personal chip | Its label and hover name what it rests on |
| Single line breaks | Kept (`white-space: pre-line`) |
| A turn still running when the chat is reopened | Drawn from `running`, with its step lines. The chat is read again every 2.5 s until the answer is kept (`useKeptChat`) |
| A stopped or failed turn | Read again until the server's finished answer takes its place, for up to 5 minutes |
| A-013 F1: Stop | The send button turns into a red stop square while an answer is written (`PromptBox` `onStop`). Hidden on the backend until it can cancel (C-B1): `CAN_STOP` in `backend.ts`, or `VITE_CHAT_CANCEL=1` |
| A-013 F2, F3: the rule card and the context note | `AnswerNotes`, under a finished answer and before its footer, from the `rule.confirm` and `context` events (C-B6). The mock sends both |
| A-013 F7: a whole answer | Shown a paragraph and a card at a time (`ResponseText` `reveal: 'block'`); the mock still streams word by word |
| A-013 F17: "Your words" | A personal source with `verbatim: true` reads "Your words" on its chip (C-B9) |

### Still open on the app's side

| A-037 row | Why it waits |
| --- | --- |
| Word by word again | When the check can run while the answer streams (C-B8) |
| The note and the card, live | Built; they show once the backend sends the events (C-B6) |
| The Stop button, live | Built; shown once the backend can cancel (C-B1) |
| Web lookup consent, the privacy level, the taste record, links-only answers | A-013 F4, F5: the settings pop-up, built later, and C-B10, C-B11 |
| A usage view | A-013 F6: in the settings pop-up, with C-B12 |
| A chat's `flags` | Never set by the server (search-loop F13) |

## 2. Self-scroll

The New page's prompt box in "Scroll session" mode, a scroll session's page (its query bar, the feed, the thumbs on each card, the offer at the end), and a session reopened from the sidebar or the start screen's "Scroll sessions" cards.

### What the app calls

| Call | App code | Setting | Backend | Checked |
| --- | --- | --- | --- | --- |
| `POST {feed}` with `{query, options, sessionId, searchId}` → one search of a kept session | `selffeed/search.ts` › `createHttpFeedSearch` | `VITE_FEED_SEARCH_URL` = `…/app/feed-search` | `channels/app.py` › `_feed` › `app_session_search` | Live |
| The same, with `more: true` → that search's next page | as above, from `useFeedSearch` › `more` | as above | as above | Live (the fake model answers 503) |
| The same, with `exclude` and `includeOutside: true` → more beyond the saves | `useFeedSearch` › `extend` | as above | as above | Read |
| `GET {feed}?sessionId=` → the session's searches and the one running | `selffeed/search.ts` › `createHttpFeedSessionLoader` | as above | `do_GET` › `kept.searches`, `app_progress` | Live |
| `POST {suggestion-feedback}` with `{itemId, url, query, feedback, at}` | `selffeed/feedback.ts` | `VITE_SUGGESTION_FEEDBACK_URL` = `…/app/suggestion-feedback` | `app_rate_card` | Live |
| A search with no session: `{query, options, exclude?}` → `{total, items, message?}` | as the first row, from a board's prompt | as above | `_feed` | Read |

**The ids:**
- `sessionId` is the scroll session's workspace record (`scroll_…`), made by `workspace.createChat(…, 'scroll')` as the search starts. The backend answers 400 for an id that's a chat's.
- `searchId` is the app's (`q_` and 20 hex characters), one per search. The same id sent again is answered from what was kept, never run twice.
- `itemId` on a thumb is the backend's own item id (`web-…`), kept as the card's id, so a thumb on a kept card is kept across a restart.

**The answer to a session search:** `{searchId, total, items: [{id, url, title, source?, feedback?}], more, message?}`.
- `total` is the links sent, not every match (A-028). The app says "24+ results" while `more` is true.
- `message` comes with an empty page: "No more good matches were found."
- `feedback` is `good` or `bad` on an item already rated.

**A kept session** (`GET`): `{sessionId, searches: [{id, query, options: {includeOutside}, at, items, total, more, fromChatId?}], running: [{searchId, query, at, state, steps}]}`, or 404 when nothing is kept.

**Refusals:** 400 (nothing to search for, a chat's id), 404 (`more` of an unknown search), 413 (the session holds no more searches), 503 (the search couldn't run), 500 (it failed).

### Is it right?

Checked in a browser against the real routes with the backend's fake model (`app/e2e/backend/live-scroll.cjs`, 11 checks). These work:
- a session from the New page sends its session and search ids;
- the cards drawn, the creator after a video's title, and "4+ results" while more may come;
- a thumb sent under the backend's item id;
- the next page asked for near the end;
- a reload, then the session reopened from the server: not searched again, its thumb still lit;
- a session left while a slow search ran and reopened: drawn as under way, then its result arrived with no new search.

Read, not run:
- a further page's items: the fake model can't make one, so the backend answers 503. The app tries twice, then stops paging and offers the end;
- the end offer's search beyond the saves, with `exclude` (outside results come only for a person who consented on the test page, A-028);
- a refusal's words in place of the results (413 for a full session);
- a running search's step lines (the fake model's feed search sends none).

The mock (no `VITE_FEED_SEARCH_URL`) still searches, and a session opened again searches again.

### What the backend should change

| # | Change | Why | Size |
| --- | --- | --- | --- |
| S-B1 | **Cancel a search** (as C-B1). Stop the search when its request closes. | A new search, or a new query in the bar, aborts the old request in the app. The server still runs it, and the next waits behind it. | With C-B1 |
| S-B2 | **Read `model` and `effort` for a search, or say they aren't.** The app sends the pickers' choice; `_feed` reads only `includeOutside`. | The pickers sit under the scroll composer, so they look as if they apply. | Small |
| S-B3 | **Say when `total` is a real count.** Send `exact: true`, or a count of all matches, when the backend knows it. | The app can drop the "+" then. Until then it's kept while `more` is true. | Small |
| S-B4 | **A further page under the test fixtures.** The fake model answers a `more` page with 503. | So the harness can check the page's items. | Small (tests only) |
| S-B5 | **Answer a question about a paused item** (A-013 F10): a chat request that names the item (its url) and the moment it was paused at (seconds), answered from what is in it then. For YouTube, the model can be given the video and the moment (search-loop A-017's YouTube input); other platforms later. The app can't capture a frame of a cross-origin player itself; the desktop app's webview could, later. | The box under the feed ("Ask a question about what's going on") then answers about the paused video. | Large |
| S-B6 | **Send the search's `query` with a seeded session's first answer.** `_seed` keeps it; `_search_body` leaves it out. | The app shows the chat's last question in the bar, which is what `_seed` uses, but it would rather show what's kept. | Small |
| S-B7 | **Keep where the person was in a scroll session**: the item last in focus, with the session (`PUT …?sessionId=…` `{"at": "<item id>"}`, read back with the `GET`). | The app keeps it in this browser only (A-013 F47). | Small |
| S-B8 | **Send `image` for Instagram items** when the backend has the post's picture. | The app asks Instagram for it by the post's address (`/p/{code}/media/`), which tells Instagram which post (A-013 F51). | Small |

### What the app changed (3 Dec)

| A-037 row | Now |
| --- | --- |
| Sessions kept on the server | Each search names its session and search. Opening a session reads it back (`feed.open`) and shows its latest search as left; nothing kept, or no backend: it searches again. The start screen's "Scroll sessions" are the workspace's latest two, not stand-ins |
| `more` | Asked for when the person scrolls past the last item, into a loading card where the page will be (4 Dec; no longer at 80% through), while the backend says there's another page and a page brings something new; two failures in a row stop it. The loading card offers "Also search the web" (A-013 F45); the end prompt waits until there are no more pages |
| Earlier searches in a session (4 Dec) | A new search with different words keeps the one before it above, past a break: scrolling up from the new search's first item reaches "That's the end of “…”", then the older search's last item. Opening a session shows its earlier searches the same way, from the `GET`'s `searches`. The place in the session is kept in this browser until S-B7 |
| A thumb already given (`feedback`) | Shown as given on a reopened session (`useSuggestionFeedback` › `seed`), unless rated again here since |
| `total` is the links returned | "24+ results" while more may come |
| A search's step lines | On a reopened running search, the latest step line shows in the bar and in the middle of the page, read every 1.2 s, its time counting from the search's `at` |
| The creator, `source` | After a video's title, muted, unless the title names it already. History's cards wait for section 5 |
| The server's words | A refusal's words show in place of the results. A search that found nothing shows `message`, else "Nothing you’ve watched or saved matched that." |
| `fromChatId` (A-013 F8) | "Scroll through these" under an answer with cards: a new scroll session in the chat's project, its first search sent with `fromChatId` and no query, shown under the chat's last question. Checked live |
| The pickers under the scroll box (A-013 F11) | Folded away in a scroll session, and on a project's page in scroll mode, until S-B2 |

### Still open on the app's side

| A-037 row | Why it waits |
| --- | --- |
| A self-scroll measured and sent to History (`PUT /app/history/sessions/{id}`) | Section 5 |
| "View all" scroll sessions | A-013 F9: History, filtered to scroll sessions (section 5) |
| Asking about the results (the box under the feed) | A-013 F10: about the paused item, once S-B5 is there. Logs a line until then |
| The model and effort pickers under the scroll box | Back once the backend reads them (S-B2) |

## 3. Workspace and personal context

The sidebar's projects and chats, a project's page (its name, description, instructions, context files and pasted texts, memory switch), and the Context page (the personal context's lines, the person's own text, the never-mention list, suggestions, history and backups).

### What the app calls

| Call | App code | Setting | Backend | Checked |
| --- | --- | --- | --- | --- |
| `GET {workspace}` → `{projects, chats, context}` | `workspace/stores.ts` › `createHttpWorkspaceStore` | `VITE_WORKSPACE_URL` = `…/app/workspace` | `service.snapshot` | Live |
| `POST {workspace}/changes` with one WorkspaceChange → the snapshot after it | as above, from `useWorkspace` | as above | `service.change` | Live |
| `GET {workspace}/events` → the snapshot, whole, when it changes elsewhere | as above | `VITE_WORKSPACE_LIVE=1` | `_topic_events` › `_ws_events` | Live |
| `PUT`, `GET`, `DELETE {workspace}/context/{id}/file` → a context file, whole | `workspace/files.ts` › `createHttpContextFileStore` | `VITE_CONTEXT_FILES_URL`, else the workspace's | `service.file_put`, `file_get`, `file_delete` | Live (`PUT`, `GET`) |
| `GET {context}` → the ContextSnapshot | `context/stores.ts` › `createHttpContextStore` | `VITE_CONTEXT_URL` = `…/app/context` | `appstore/context_store.py` | Live |
| `POST {context}/changes` with a ContextChange → the snapshot after it | as above | as above | `context.apply_change` (a port of `context/changes.ts`, checked by a golden file) | Live |
| `GET {context}/events` → the snapshot when a chat writes a line | as above | `VITE_CONTEXT_LIVE=1` | `_context_events` | Live |
| `GET {context}/history`, `GET {context}/backups`, `POST {context}/backups/{id}/restore` | as above | as above | `context_store` | Read |

The live events are unnamed `data:` lines, which is what the app's `EventSource.onmessage` reads.

**What the backend does with a project** (search-loop A-041, accepted, on with `MVP_APP_PROJECTS=1`): a chat reads its project's instructions (the first 3,000 characters), its pasted texts and plain-text files (2,000 characters each, 5,000 in all), and 30 of the project's lines. Other files are named to the model as not read. With the memory switch off, the chat reads only the project's lines. The chat's project comes from the server's record of the chat.

**Caps:** 2,000 projects, 20,000 chats, 10,000 context items, 1.2 MB a change, 25 MB a file, 400 kB a turn. Over one, 409 or 413 with words.

**Kept on the device:** the backend keeps the context, its files, turns and everything else on the person's own computer (search-loop `appstore/kinds.py`, "device"). Platform logins are never sent to it at all. Nothing in the app sends any.

### Is it right?

Checked in a browser against the real routes (`app/e2e/backend/live-workspace.cjs`, 11 checks). These work:
- a new project and its instructions, kept on the server;
- a text file (with its text) and a PDF, both as context items, and the PDF itself kept whole;
- a folder of eight texts, 1.5 MB in all, kept whole in two changes (one change of it is refused with 413);
- a chat in the project: its record, with the project, reached the server before its first message;
- a line added to the context on the server (as a chat would) showed on the Context page without a reload;
- a chat renamed on the server showed in the sidebar without a reload;
- after a reload, the project and its files, read back from the server.

Read, not run:
- history, backups and a restore;
- a change over a cap refused, and shown in a toast in the server's words;
- the chat reading the project (the harness runs without `MVP_APP_PROJECTS`; search-loop's own eval covers it).

### What the backend should change

| # | Change | Why | Size |
| --- | --- | --- | --- |
| W-B1 | **Say which limit a 413 is.** "That is too long." for a change over 1.2 MB; say "A change can be at most 1.2 MB." | The words are shown to the person as they are. | Small |
| W-B2 | **Keep a file only for a context item it holds.** `file_put` stores a file for any id. | A file whose item was refused, or later removed, stays on the server. The app now sends files only for items the server kept. | Small |
| W-B3 | **Set a chat's `flags`** when it makes a rule (search-loop F13). | The sidebar's rule icon never shows. | Small |
| W-B4 | **Read PDFs and other files**, later (A-041). | Until then the app says they aren't read (A-013 F14). | Larger |
| W-B5 | **Read all of a project's instructions**: `PROJECT_INSTRUCTIONS` from 3,000 to 4,000 characters, the most the app's box takes now (A-013 F13). Pasted texts and text files stay at 5,000 in all for now. | Chats should read all of the instructions. The app says "Chats read the first 3,000 characters for now" past 3,000 (`INSTRUCTIONS_READ`), until then. | Small, with an eval run |
| W-B6 | **Read all of a project's lines** (`PROJECT_LINES`, 30), and keep them few: past 30, look at the lines again and combine those that say the same thing, as suggestions the person accepts (A-013 F15). | Chats should read everything. The Memory dialog says how many chats read past 30, until then. | Medium (a prompt and an eval) |
| W-B7 | **The consent text that names what a person adds to a project**, in onboarding; `MVP_APP_PROJECTS` stays off until then (A-041). | The Instructions and Context dialogs remind them already (A-013 F16). | Small, with onboarding |

### What the app changed (3 Dec)

| A-037 row | Now |
| --- | --- |
| Send the chat's `projectId` with `chat.create` before its first message | A chat's messages wait for the workspace's changes made so far to be sent (`afterReady` in `chat/transports.ts`, at most 3 s), so the server knows the chat and its project first |
| Caps: show the server's words on a 409 or 413 | A refused workspace change is taken back and its words shown in a toast; the same for a file that couldn't be kept. The Context page already shows its own |
| (Found while checking) A change over 1.2 MB | A large add (a folder of texts) is split into changes under 1 MB, in order (`inParts` in `useWorkspace`) |
| (Found while checking) A file kept for a refused item | Files are sent once the add has landed, only for the items the server kept (`settled()` answers with the confirmed snapshot) |
| Evidence marked `verbatim: true` | In the evidence type, and kept through edits. How to show it: A-013 F17 |
| The personal context, `VITE_CONTEXT_URL`, `VITE_CONTEXT_LIVE` | Were in place. Checked live |
| What chats read (A-013 F13–F15) | The instructions box is smaller and takes 4,000 characters, counts from 3,600, and says when chats read less of it (`INSTRUCTIONS_READ`). The Context dialog says chats read text files and pasted text up to 5,000 characters in all, and marks a file they don't read "Not read by chats" (a plain-text file is read from the file the server keeps, so only other kinds are marked). The Memory dialog says how many lines chats read, past 30 |
| The reminder (A-013 F16) | The Instructions and Context dialogs say what's added is sent with the project's chats to the AI that answers them |
| `verbatim` evidence (A-013 F17) | Its source reads "Your words, in: <chat>" |
| A line kept until a day (A-013 F18) | "until Dec 10", muted, after a line whose `expiresAt` is a midnight (UTC); nothing for a line kept for a week, which ends at any other moment (`lastDay` in `context/render.ts`) |

### Still open on the app's side

| A-037 row | Why it waits |
| --- | --- |
| The notes on what chats read | Go once the backend reads all of it (W-B4, W-B5, W-B6) |
| The consent text that names project text | A-013 F16, with onboarding (W-B7) |

## 4. Plugins and imports

The Plugins page and a plugin's own page, for the two sources the backend has (YouTube and Instagram, which come in by an export the person sends), and the import of that export: sending the file, and the job that brings it in, stage by stage.

### What the app calls

| Call | App code | Setting | Backend | Checked |
| --- | --- | --- | --- | --- |
| `GET {plugins}/plugins`, `GET {plugins}/plugins/catalog` | `plugins/stores.ts` › `createHttpPluginsStore` | `VITE_PLUGINS_URL` = `…/app` | `appstore/plugins_port.py` | Live |
| `GET {plugins}/plugins/{id}` → `{detail}`: its page, with steps built from its imports | as above, from `usePluginDetail` | as above | `Plugins.detail`, `connection` | Live |
| `POST …/install`, `PATCH …` (`enabled`), `DELETE …/install`, `POST …/connect`, `DELETE …/connection`, `PATCH …/permissions` | as above | as above | 200 for what's already so; 422 with words for the rest (a source can't be turned off, uninstalled or signed in to) | Live (turning off) |
| `GET {plugins}/plugins/events` → `plugin`, `connection` and `import` events | as above: one stream, shared by the list, the page and the imports | `VITE_PLUGINS_LIVE=1` | `_plugins_state` (mvp75) | Live |
| `GET {plugins}/imports` → `{imports, waiting}` | `imports/stores.ts` › `createHttpImportsStore` | `VITE_PLUGINS_URL` | `importjob.view` | Live |
| `POST {plugins}/imports?name=<file>`, the file as the body → 202 `{name, imports}` | as above (by XMLHttpRequest, for the upload's progress) | as above | `ch.upload` → the person's inbox; the scheduler takes it in | Live |
| `POST {plugins}/imports/resume` → 202, or 409 with words | as above | as above | `Refresher.resume` | Read |
| `PATCH {plugins}/plugins/{id}/history` `{enabled}` → `{detail}` | `plugins/stores.ts` › `setHistory`, from the source's connection "…" | as above | not yet (P-B7); shown only when the detail has `history` | Mock |
| `POST {plugins}/imports/consent` `{google: true}` → 202 `{imports}` | `imports/stores.ts` › `consent`, from the import card | `VITE_IMPORTS_CONSENT=1` | not yet (P-B8) | Mock |

**An import** is one job of nine stages (search-loop A-038): `upload`, `read`, `vectors` and `switch` bring the export in and can fail it; `video_info`, `video_text`, `privacy`, `themes` and `sessions` run after, and each only skips or fails itself. A stage has a `status` (`pending`, `running`, `done`, `failed`, `skipped`, `interrupted`), and may have `done`, `total`, `estimateUsd`, `costUsd`, `seconds` and a `note` from a fixed list. The import has its own `status` (`running`, `done`, or why it wasn't brought in), `working` (true while later stages run), `sources` (the plugins whose files it brought in), `costUsd` and, once done, `newItems`.

**Which page shows which job:** the newest whose `sources` names the plugin. Until a job names its sources, the job that appears first after a file is sent from a plugin's page is that page's (`useImports`).

### Is it right?

Checked in a browser against the real routes (`app/e2e/backend/live-plugins.cjs`, 19 checks), with a made-up import job in the harness whose stages move over about ten seconds and touch no library (`harness_test.py` › `fake_refresher`). These work:
- the two sources listed, and the Social media category with its own icon;
- a source's page with no Connect, Reconnect or Disconnect, and "Disable" (the plugin, not its history) in its header's "…";
- "How to get your file" under the steps, with its link to Google Takeout;
- a Takeout sent from YouTube's page: the upload, the job on the page, all nine stages, a counted stage's "n of m", "Send a new export" waiting until the job is in, then "Brought in on Dec 3 · 3 new items. One step didn't run." and the skipped stage's reason;
- the job's moves arriving as `import` events (one read of the list in all); built without `VITE_PLUGINS_LIVE`, the list is read every 1.5 s while a job works instead;
- the page read again when the window comes back into view;
- a file that isn't an export, from Instagram's page: "This export wasn't brought in", the server's reason once, and "Send it again";
- disabling a source from the list: the server's 422 words in a toast, until P-B7.

On the stand-in (`app/e2e/mock-imports.cjs`, 23 checks): the history switch and its warning, "History off" and "Turn it back on"; the guide's link; two parts of a Takeout sent one after another as one job ("Sending 1 of 2 files"); the video stages skipped for want of Google, then run by "Allow and run them"; with `showCosts`, each stage's cost or estimate and the job's total; a done import step with no second send button, "Add another import", Refresh while a job runs, and two imports as two cards.

Read, not run:
- "Pick up" (`POST /imports/resume`) for a stage a stop cut off: the harness can't stop its server mid-job;
- a 413 for a file over the server's limit (2 GB by default).

Found while checking:
- the backend writes an import's `sources` only when the import ends (`refresh.py`), so a running job doesn't say whose file it is (P-B2);
- a stage that fails says `it stopped (<the exception's type>)`, and other notes are terse ("no consent to Anthropic", "not set up on this server"): shown as they are, after "Skipped:" or "Stopped:" (P-B3).

### What the backend should change

| # | Change | Why | Size |
| --- | --- | --- | --- |
| P-B1 | **Send `authorization` on each plugin record** (the list and the `plugin` event), as the page's detail does. | The list's "…" offers turning a source off, which is refused with 422; the app hides it once the record says `export`. | Small |
| P-B2 | **Write an import's `sources` as soon as its files are classified**, before the `read` stage, not at the end. | A running job can't be shown on its plugin's page unless the app sent it; one dropped in the inbox, or sent from the test page, shows only once it ends. | Small |
| P-B3 | **Word the stages' notes for the person**, or send a code the app words: no exception names (`it stopped (KeyError)`), and "you haven't agreed to send this to Anthropic yet" rather than "no consent to Anthropic". | They are shown as they are. | Small |
| P-B4 | **Say the limit in the 413**: "A file can be at most 2 GB." (as W-B1). | The words are shown as they are. | Small |
| P-B5 | **A Takeout in parts, and resumable uploads**, later: a file of several GB is sent in one request today, and a dropped connection loses all of it. | Takeout splits large exports into parts of 2 GB or more. | Medium |
| P-B6 | **One agreed list of plugin and action ids** (search-loop plan B9) with the app's registry. | Only `email.send` matches the app's stand-ins. Needed before rules and integrations go live (page 7). | Medium, both sides |
| P-B7 | **Two switches for a source** (A-013 F21). Its history: `history: {enabled}` on its detail, and `PATCH /plugins/{id}/history {enabled}` answering `{detail}`; off sets aside what its exports brought in (search, answers, digests, themes, rules leave it out) and deletes nothing, until it's back on. The plugin: let `PATCH /plugins/{id} {enabled: false}` stop it reaching the account (sign-in, playlist, actions) instead of refusing with 422. | The app shows both: Disable in the plugin's menus, the history's switch (with its warning) in the connection's "…". | Medium: every reader of the library has to honour the switch |
| P-B8 | **Allow Google from the import card** (A-013 F20): `POST /imports/consent {google: true}` records `consent_video:{handle}` and runs the stages of the last import that skipped "no consent to Google"; 202 `{imports}`. Onboarding's consent screen sets the same state. | "Allow and run them" on the card, built behind `VITE_IMPORTS_CONSENT=1`. | Small |
| P-B9 | **The right to act on a YouTube account** (A-013 F22): a Google sign-in with the write scope (`youtube.force-ssl`) kept apart from the Takeout, its token stored per person, and each action checked against the person's permissions before it runs (rules 5 and 6). To be worked out: Google's verification of an app with that scope, and what happens when the token is revoked. Until then YouTube's actions can't be allowed, and its Permissions tab says so. | The Permissions tab and a chat's permission request (C-B13) need something to grant. | Large: Google's app verification |
| P-B11 | **Direct connections** (A-013 F71), for the "Connect" step the app now shows beside the export. **YouTube:** the Google sign-in with `youtube.readonly` (least privilege, docs/07; A-015), and a scheduled read of likes (`videos.list?myRating=like`), playlists and subscriptions as a source's items, deduplicated against the Takeout's; a revoked or expired token turns the connection to `attention`. The API never gives watch history: that stays with Takeout (the Data Portability API's daily activity is for EU, UK and Swiss accounts only, after Google's restricted-scope review). **Instagram:** no official API reads a personal account's saves or likes (the Graph API covers a business or creator account's own posts), and a sign-in that reads them some other way breaks `AGENTS.md` rule 7. The one route within the rules is Meta's "Export your information" set to repeat (daily, weekly or monthly) to the person's Google Drive or Dropbox, picked up from there as an export the person handed us (A-022 part 5, Proposed). To be worked out: a Drive or Dropbox permission that can see that folder (Drive's full read scope is restricted and needs Google's review), and whether Meta offers the repeating export to US accounts. Until then Instagram's Connect step can't go live; the account step's `status` and `action` come from the backend like any other step. | The app shows a "Connect your Instagram account" step and YouTube's sign-in wording on the stand-in (`mock/pluginDetails.ts`); the Authorization fact reads "Sign in, or send a file" when an export source has an `account` step. | Large: Google's review for Drive, Meta's export to be tried on a real account; YouTube alone is Medium |
| P-B12 | **Every import, by id** (A-013 F70): `GET /imports` lists each import of the person (paged past the last 20 or so), each with its `id`; `POST /imports/resume` and `/imports/consent` take an import's `id` so an older card can be picked up or allowed too. | Each import has its own card now; only the newest offers Pick up and "Allow and run them", since the server acts on the last import. | Small |
| P-B10 | **A guide from the backend** (optional): how to get each source's file, with its link, on the detail. | The app keeps the guides itself for now (`plugins/exportGuides.ts`); the backend knows what it can read (HTML or JSON, which parts). | Small |

### What the app changed (3 Dec)

| A-037 row | Now |
| --- | --- |
| An upload address, from "Send a new export" | The button opens a file picker (`.zip`, `.tgz`, `.gz`, `.json`); the file goes to `POST /imports?name=` with its progress shown ("Sending your file · 45%") (`imports/stores.ts`, `useImports`) |
| An import's stages, on the plugin's own page | A card under the export step (`ImportCard`): "Bringing in your export", each stage with a dot, its name and its count, time or reason; a hairline bar under a counted stage under way. While it runs (18 Dec, A-013 F72): one line for the step it's on ("2/9 · Reading the export · 0 of 4") over that step's bar, and "Show all steps" for the list. Once in: "Your export is in … The last steps are still running." while later stages run, then "Brought in on <day>" with the stages folded behind "Show the steps". Not brought in: the reason and "Send it again". The backend's own "Reading your export" step and its note on the connection give way to the card |
| A stage that was cut off, and `POST /imports/resume` | "Stopped before the end" and **Pick up**, for a done import with an `interrupted` stage; a 409's words in a toast |
| Hide uninstall, turn off and sign-in for `authorization: "export"`, and show the 422s | A source's page has no Connect, Reconnect or Disconnect unless it has actions of its own (which need a sign-in, A-013 F22). "Disable" is in its menus again (A-013 F21: the plugin, apart from its history); the backend's refusal shows in a toast until P-B7 |
| The `import` event on `/plugins/events` | Read (`toPluginsEvent`), and the store's one stream is shared by the list, the page and the imports. Without events the list of imports is read again while a job works |
| Read a plugin's page again on focus | `usePluginDetail` reads it again when the window comes back into view, and when a job ends (`settled`); the list is read again then too |
| A catalog icon named `users` | A glyph for it (`CATEGORY_GLYPHS.users`) |
| Stage statuses and fields; store methods for the upload and `GET /imports` | `imports/types.ts`, `records.ts` (checked on the way in) |
| (On the device) | A stand-in store plays a job through when no backend is set: an Instagram file skips the video stages; a file that isn't a `.zip` or `.json` is refused; YouTube's video stages skip until Google is allowed |
| (A-013 F19) | With the `showCosts` setting (`VITE_SHOW_COSTS=1`), each stage shows its cost, or its estimate while it waits ("est. $0.040"), and the done card the job's total ("$0.018 in all") |
| (A-013 F20) | "Allow and run them" on a done import whose video stages skipped for want of Google, with why in a line; behind `VITE_IMPORTS_CONSENT=1` (P-B8) |
| (A-013 F21) | "Turn off this history" in a source's connection "…", after a warning ("Turn off your YouTube history?"); then "History off", a line that nothing is deleted, and "Turn it back on" (P-B7) |
| (A-013 F23) | The file picker takes several files; they go one after another, as one export ("Sending 2 of 3 files · 45%") |
| (A-013 F70, 18 Dec) | Every import its own card, newest first (`toImportCards`, `useImports.jobsFor`); once one is in, the send step gives way to the cards and **Add another import** under them; **Refresh** on a card still running reads `GET /imports` again at once |
| (A-013 F71, 18 Dec) | A "Connect your Instagram account" step beside the export, and YouTube's sign-in said to bring in likes, playlists and subscriptions: the stand-in only, P-B11 |
| How to get the file | "How to get your file" under the steps: open until something is in, then folded. Takeout: YouTube only, history as JSON, no videos, a .zip of 2 GB; Instagram: JSON, all time, messages left out; each with its link (`ExportGuideCard`, `plugins/exportGuides.ts`) |

### Still open on the app's side

| A-037 row | Why it waits |
| --- | --- |
| A debug switch for `showCosts` | The settings pop-up, built later (A-013 F19) |
| The yes that names Google in onboarding | Onboarding, deferred (A-013 F20); the card's button waits on P-B8 |
| The history switch, live | P-B7: shown once the detail has `history` |
| YouTube's own actions (unsubscribe, subscribe, playlists) in its Permissions tab, and asked for in a chat | P-B9 (the right to act), C-B13 (the request in a chat); the backend sends no `actionGroups` for YouTube yet |
| One list of action ids | P-B6, with page 7 (Rules) |
| Instagram's and YouTube's Connect, live | P-B11: the backend for either; the screens are built on the stand-in (A-013 F71) |
| `source: "imported"` on a session, a session's digest | Page 5 (History) |
| The import job's `adding` and `pending` sources for the Tracker | Page 6 (Tracker) |

## 5. History

The History page: the person's sessions on a wheel, newest first, and the digest of the one in focus. The backend's sessions are worked out from an export (search-loop A-038); a digest is written only when the person asks for it, under a daily quota (search-loop A-042, Proposed: needs both founders, `MVP_DIGESTS=1`). Sessions the app measures itself (A-043, Proposed, `MVP_SESSIONS_LIVE=1`) wait for the app to measure a self-scroll (plan B4).

### What the app calls

| Call | App code | Setting | Backend | Checked |
| --- | --- | --- | --- | --- |
| `GET {history}/sessions?limit=20[&cursor=]` → `{sessions, next}`; 410 for a cursor that no longer stands | `history/stores.ts` › `createHttpHistoryStore`, from `useScrollHistory` | `VITE_HISTORY_URL` = `…/app/history` | `sessions.page` | Live (410 read, not run) |
| `GET {history}/sessions/{id}/digest` → the digest, or 404 | as above, as a session comes into focus | as above | `sessiondigest.kept`; reading never writes or spends | Live |
| `POST {history}/sessions/{id}/digest` → 200 `{status: "kept", digest}`, 202 `{status: "writing", quota}`, or why not (403, 404, 409, 429) | as above › `writeDigest`, from "Write a digest" | as above | `AppChannel.digest_ask` | Live |
| `GET {history}/digests` → `{on, quota: {limit, used, left, day}, writing, failed}` | as above › `digests`, once as the page loads and after a refusal | as above | `AppChannel.digest_view` | Live |
| `GET {history}/events` → `session`, `session.ended`, `session.removed`, `digest`, `digest.failed`, `resync` | as above | `VITE_HISTORY_LIVE=1` | `_history_events` (mvp75, mvp77, mvp78) | Live (`digest`); the rest read |
| `PUT {history}/sessions/{id}` | `saveSession`: nothing calls it yet | as above | `sessions.put_live` | Not called (plan B4) |
| `PUT`, `DELETE {history}/sessions/{id}/chats/{chatId}`; `DELETE {history}/sessions/{id}` | none yet | | `sessions.tie`, `untie`, `delete` | Not called (A-013 F28) |

**A session** has `id`, `startedAt`, `duration` (`estimated` with its `basis` for an imported one), `items` (each with its own id within the session), `chats`, and now `source` (`imported` or `app`), `notListed` (`{private, friends}`, counts only) and, for one the app measured, `status` and `endedAt`. **A digest** keeps the app's draft shape: `sessionId`, `title`, `sections` of `paragraphs` of `inlines`, `processorVersion`, `createdAt`; the backend's headings are fixed ("What it was about", "What stood out", "So what") and a named title is a `cite` of that item.

### Is it right?

Checked in a browser against the real routes (`app/e2e/backend/live-history.cjs`, 15 checks), with the made-up library's estimated sessions and a made-up digest model that cites the first item it's shown (`harness_test.py` › `digest_step`), three digests a day. These work:
- the imported sessions on the wheel, each time an estimate ("~") and with an "Imported" chip;
- today's quota read once as the page loads;
- a session with a digest kept shows it, with no button;
- a session with none: "Write a digest" and "3 of 3 left today"; then "Writing the digest of this session…", and the digest with its three headings and a title that opens what was watched, arriving as a `digest` event (no second read of the digest);
- the next session says one fewer is left; once they're used, "None left today" and the button waits.

On the stand-in (no backend): the same, five a day, and what isn't listed ("1 private item and 2 friends’ posts aren’t listed.").

Read, not run: a 410 for a page (the list is read again from the top), `resync`, `session.ended`, `digest.failed` (its words stay on the session with "Try again"), and a 403 when the chat is off for the person or has no consent to Anthropic.

Found while checking:
- every session in focus costs one `GET …/digest`, a 404 for most: the record could say whether it has one (H-B1);
- a failed attempt counts against the quota, even one that failed on our side (H-B2);
- with digests off, `GET …/digest` answers the same 404 as "not written yet"; the app reads `on` from `GET /digests` and offers nothing then.

### What the backend should change

| # | Change | Why | Size |
| --- | --- | --- | --- |
| H-B1 | **Say on each session whether it has a digest** (`digest`: `"kept"`, `"writing"` or `"none"`; or its `createdAt`), so the app reads one only when there is one. | One request a session in focus, mostly 404s, as the wheel turns. | Small |
| H-B2 | **Don't count an attempt that failed on our side** (the model's error, a check that left no sentence), only the person's own asks that were written or refused for them. | A day's quota of five can go on failures the person can't help. | Small |
| H-B3 | **Keep `digest.failed` past a restart** (today in memory). | A failure said once on the stream is lost on a restart; the session then shows "Write a digest" as if never tried, though the quota counted it. | Small |
| H-B4 | **A digest of a measured session** (A-042's "Which sessions"), once the app measures (plan B4). | The app shows the button only for imported sessions for now. | Medium |
| H-B5 | **Accounts that are the person's own** (A-013 F26). The DM adapter's own-account suggestion as `docs/05-processor.md` describes it (threads with a high share ratio, `own_accounts` `status: suggested`, one question to confirm; the contract already has `OwnAccount` and the `own_account` question), with routes for the app: `GET {history}/own-accounts` (suggested and confirmed, each with its counts of threads and shares, never message text) and `PUT …/own-accounts/{id}` `{status: "confirmed" \| "rejected"}`, and a way to name one the person knows. The suggestions are asked about at the start, as the first export comes in (A-014). A confirmed account's thread becomes a self-share thread (`share_audience: "self"`) and the account's own posts stop counting as a friend's; sessions and the tracker are built again. | Things the person sends to their own accounts to keep are counted as shares to friends today, and an own account they follow both ways makes its posts "friends' posts", so they go unlisted and out of every digest. Fits the docs: nothing of it is built on search-loop. | Medium |
| H-B6 | **A setting to list a session's private items** (A-013 F26): items hidden under the privacy level are the person's own; with the setting on, a session lists them, each marked `private: true`, and still leaves them out of a digest. A route to read and set it, beside C-B11's privacy level; the same setting lists a Tracker day's private items in `history_day` (A-013 F31). Friends' posts: a second setting, off by default, under A-014 (accepted): each listed as its link and its creator's handle only (`friend: true`, no `title`), never in a digest, search, the tracker, a board's reading, an agent, a log or an eval, with a test for each. | The person chose to see everything they watched in their own history. | Small |
| H-B7 | **Don't import a session the app measured** (A-013 F25). A scroll in the app's own scroll sessions is measured there (`source: "app"`); when the export that holds the same views comes in, the imported session that overlaps it (same items, same time) is left out, or its items folded into the measured one. | Otherwise a self-scroll shows twice on the wheel once the export comes. Only measured sessions are self-scrolls; imported ones are what was watched elsewhere. | Medium |
| H-B8 | **The scroll's prompt tells two asks apart** (A-013 F28). A question typed during a self-scroll is routed: about the item on screen (answered in place, as S-B5), or a new chat that starts from that item, created already tied to the scroll session (`PUT {history}/sessions/{id}/chats/{chatId}` done by the backend) and opened by the app. The router answers `{route: "item" \| "chat", itemId, chatId?}` before any answer streams, and says which it chose so the app can offer the other. | A chat started after a scroll comes from the scroll session and should stay tied to it, with no linking by hand. | Medium (with S-B5) |
| H-B9 | **A page of the person's own accounts, a platform at a time, and exports from several of them** (A-014, A-013 F32). Beside H-B5's list: `POST …/own-accounts` to add one by handle, `DELETE …/own-accounts/{id}` to cross one off (its threads go back to friends' and the counts are built again), and an export that says which of the person's accounts it is from (the adapter reads the export's own profile file), so a second account's export is brought in beside the first, with the same items counted once. | The person keeps more than one account on a platform and sends things between them. | Medium |

### What the app changed (3 Dec)

| A-037 row | Now |
| --- | --- |
| A "write a digest" button and the call (A-042) | "Write a digest" where the digest would be, for a session that can have one (not `source: "app"`), only when `GET /digests` says `on` (`SessionDigest` `ask`, `useScrollHistory.writeDigest`) |
| `GET /digests`: how many are left today | "2 of 3 left today" beside the button; "None left today" and the button waits (A-013 F24) |
| A `digest.failed` event; 202, 429 with words, 409 | "Writing the digest of this session…", a line that glints, until the `digest` event (or, without events, until it can be read); a refusal's or failure's words on the session, with "Try again" |
| `source: "imported"` on a session | An "Imported" chip in its facts, whose hover says it's worked out from an export; the digest's own words don't mention it (A-013 F25). An imported session with no digest and none to ask for says only that none is written yet |
| `notListed: {private, friends}` | A muted line under the facts: "1 private item and 2 friends’ posts aren’t listed." (A-013 F26) |
| `status`, `endedAt`, and `session.ended` (A-043) | Read; a running session shows "Still going" with a green dot in its facts, and its dot on the wheel is green (A-013 F27) |
| `resync` on the history stream; a 410 for a page | The list is read again from the top |
| No digest for a session (404) | Unchanged where nothing can be asked: the default line, or the export's |
| (On the device) | The stand-in store writes digests on request, five a day, a little later as an event; its second session has none |

### Still open on the app's side

| A-037 row | Why it waits |
| --- | --- |
| Measuring a self-scroll and sending it (`PUT`, `seenAt`, `seconds`), the 409 after it ends, its limits | Plan B4: the self-scroll measures nothing yet |
| Tying a chat to any session: "Link a chat" under "Linked chats", and "Link to a session" from the chat; removing a measured session from a "…" on the digest | A-013 F28, decided (c) and (d); the routes are there (`MVP_SESSIONS_LIVE=1`), the app's side is next. A chat started from the scroll's prompt is tied by the backend (H-B8) |
| Listing private items, and saying which accounts are the person's own (asked at the start, and a page per platform to add or cross off accounts, A-013 F32) | A-013 F26: the backend's H-B5, H-B6 and H-B9 first |
| Listing friends' posts, as links and handles | A-014, accepted 3 Dec: after H-B5 and H-B6 |
| A digest's possible additions (a one-line `summary`, `themes`, a citation of the personal context, follow-ups) | For the founders with A-042 |
| A session with no listed items, and a cap of 200 listed | Unverified: the made-up library has none |
| Reopening a session from the wheel, opening a linked chat | Later, with the self-scroll's sessions (page 2) |

## 6. Tracker

The Tracker page: the person's history as counts they can explore (app-branch A-012, accepted). The backend serves A-012's three ops from the estimated sessions, at `/app/tracker` (search-loop A-046, built; Proposed for where it differs from A-012). It asks no model and writes nothing, so it's on with no switch.

### What the app calls

| Call | App code | Setting | Backend | Checked |
| --- | --- | --- | --- | --- |
| `POST {tracker}/history_stats` `{range, action?, filters}` → `{data, evidence, meta}` | `tracker/stores.ts` › `createHttpTrackerStore`, from `useTrackerStats` | `VITE_TRACKER_URL` = `…/app/tracker` | `tracker.stats` | Live |
| `POST {tracker}/history_day` `{date, range, action?, filters}` | as above › `day`, from `useTrackerDay` | as above | `tracker.day` | Live |
| `POST {tracker}/history_trends` `{period, action?, filters}` | as above › `trends`, from the advanced section | as above | `tracker.trends` | Live |
| `GET {plugins}/events`, its `import` events | `changes`, on the plugins' stream (shared with the imports) | `VITE_PLUGINS_LIVE=1` | `_history_events` | Read; no import ran during the check |

**The stats** are A-012's shape in snake_case, with a `label` on every bar, part and source. **A day** adds `private` (a count, beside `friends`), each item's `url`, and its topic by name. **The envelope's `meta`** says `processor_version` (`tracker-v1+sessions-v1`), the person's `timezone`, and that minutes are `estimated` from an `export`.

### Is it right?

Checked in a browser against the real routes (`app/e2e/backend/live-tracker.cjs`, 19 checks), with the made-up library: YouTube and Instagram, about 780 things over six years, seven topics. Each number the page shows is compared with the backend's own answer to the same op. These work:
- the last 12 months as the page opens: the total, the sources named by their `label`, the topics as the backend's themes, the advanced stats over all time;
- a topic narrows the page by its theme id, and the total is then that topic's; a source narrows it by its platform;
- a day from the heatmap: its items in order, each title opening what was watched, its times in the person's own zone, and private items and friends' posts as a count when there are any;
- a year from the range menu, sent as its number, and that year's total;
- the advanced section's own period (`last_3_months`);
- no entertainment notice on offer (below).

On the stand-in (no backend): the same page, with TikTok's export joining a few seconds in, and the notice offered.

Read, not run: `pending` topics and records and a source `adding` while an import works, read again as the import's stream moves (the made-up import job isn't run in this check); a 400 for a year still to come (the range menu offers only the years in `years`).

Found while checking:
- two topics with the same name ("Minecraft builds", theme ids 0 and 1) show as two bars that look the same: the made-up themes, but nothing stops it on real ones (T-B1);
- the day's times were in the browser's zone while the day itself is the person's (`meta.timezone`): fixed in the app;
- YouTube is `streaming` here, `social` in the app's made-up history (A-046's open question; A-013 F29).

### What the backend should change

| # | Change | Why | Size |
| --- | --- | --- | --- |
| T-B1 | **Two topics never share a name** in one answer (3 Dec: to be avoided on the backend, per the founders): merge themes with the same label, or tell them apart in the `label` ("Minecraft builds" and "Minecraft builds (servers)"). | Two bars that read the same, each filtering to different things. | Small |
| T-B2 | **Send the entertainment notice** (A-012): measure what's scrolled in the app (A-043, plan B4), a rule that watches it, and `notify.in_app`. A-046 lists it as not built: a new RuleSpec field and a new action, which both founders agreed to on 3 Dec. | The app hides the notice on the backend until then (A-013 F30). | Large |
| T-B3 | **Name the topic's id on a day's item** (`theme_id` beside `topic`), as the bars do. | So a day's topic can narrow the page as a bar does. Not used yet. | Small |
| T-B4 | **Time a real library** (A-046's costs: 0.9 s over all time on 200,000 made-up acts, before the private items are read). | The page asks for the stats again on each filter; past a second it feels slow. | Small |

### What the app changed (3 Dec)

| A-037 row | Now |
| --- | --- |
| The tracker's ops are at `/app/tracker/{op}` (A-046) | `VITE_TRACKER_URL=<server>/app/tracker`; the store needed nothing else (the server sends no headers the app must echo) |
| Each source in `sources_in` has a `label`; a day has a `private` count; a day's item has a `url` | Read: the sources are named by their `label`; a day says "One private item and 2 posts from friends are counted but not shown."; a title opens its `url` (http and https only), in a new tab |
| A topic's id is the server's theme id, as a string; only the top 100 topics and channels | Nothing: the app sends back the `id` it was given |
| Topics are `pending` until themes are built; records until sessions; a source is `adding` while its import works | Read again as the plugins' stream says an import moved (`changes`), and every 30 s while anything waits; on the device, every 1.5 s as before |
| The import job knows which sources are still being added | As above |
| (Found here) `meta.timezone` | A day's times are shown in it |
| (Found here) the entertainment notice isn't built | Offered only on the device's stand-in (`TRACKER_NOTICE`), A-013 F30 |

### Still open on the app's side

| A-037 row | Why it waits |
| --- | --- |
| The entertainment notice on the backend | T-B2, A-013 F30 |
| `basis: measured` or `mixed` | Nothing is measured yet (plan B4); the page already says "estimated" |
| A long history's speed | T-B4 |

## 7. Rules

The Rules page: the person's rules, each one's page with its runs, and the editor. The backend serves A-035's routes at `/app/rules` in the app's own shapes (`appstore/rules_port.py`), with A-036 (a rule made on the page waits for its YES, shown its preview first) and A-044 ("Run now" answers once the run is over). Tasks are refused: there is no task runner yet (search-loop A-045, Proposed).

### What the app calls

| Call | App code | Setting | Backend | Checked |
| --- | --- | --- | --- | --- |
| `GET {rules}/rules` → `{rules}` | `rules/stores.ts` › `createHttpRulesStore`, from `useRules` | `VITE_RULES_URL` = `…/app` | `rules_port` | Live |
| `GET {rules}/rule-templates` | as above | as above | Empty | Live (none) |
| `POST {rules}/rules` (Idempotency-Key: its id) → `{rule}` | `createRule` | as above | Compiles the words, makes the preview, holds it as a draft (A-036) | Live |
| `PATCH {rules}/rules/{id}` `{status: "active", previewSeen: true}` | `updateRule`, from "Start it" | as above | Starts a draft (409 without `previewSeen`) | Live |
| `PATCH {rules}/rules/{id}` `{status: "paused"}`, `{title}` | `updateRule`, from the switch and the editor | as above | A started rule's words or time: 422; a draft's anything: 409 | Live (pause); title read |
| `POST {rules}/rules/{id}/run` → `{run}` | `runNow`, from `useRuleRuns` | as above | Runs it and answers when it's over (A-044); 409 for a draft or an ended rule, 429 over a cap | Live |
| `GET {rules}/rules/{id}/runs` | `listRuns` | as above | A run's record: when, a count ("Sent 1 pick") | Live |
| `POST …/seen`, `…/runs/{runId}/seen` | `markSeen`, `markRunSeen` | as above | Served | Read |
| `GET {rules}/rules/events`: `rule`, `rule.removed` | `subscribe`, one stream for the list and a rule's runs | `VITE_RULES_LIVE=1` | `_rules_events` (no `run` event) | Live |
| `…/runs/{runId}/answer`, `DELETE …/allowed/{id}` | `answerRequest`, `removeAllowed` | as above | Nothing to answer: no grants or connectors on a rule | Not run |

**A rule's record** is A-035's: `status: "draft"` (read as on hold) with a `statusNote`, and while it waits, `preview.text`: what its first run would send (several lines, with links) or, for a reminder, one line saying what it would do. **Create** keeps `id`, `title`, `text`, `when` and `projectId`, and answers the rule as kept: manual, its history only, no notifications. **One waiting rule a person**: a new one replaces it.

### Is it right?

Checked in a browser against the real routes (`app/e2e/backend/live-rules.cjs`, 24 checks). The harness makes rules with a made-up interpreter ("send me …" is a rule of picks, "remind me to …" a reminder) and composer (a run sends one fixed pick). These work:
- the page offers a rule, not a task, and no Templates tab; the editor offers only the triggers the backend serves;
- a rule made on the page is said to be made once the backend answers, and waits as a draft with its preview;
- its page shows the preview ("Before it starts", its links as links); "Run now" and the switch wait until it's started;
- "Start it" sends `previewSeen`, and the rule is active on both sides;
- "Run now" shows "Running…" until the backend answers, then the run is listed ("Sent 1 pick");
- the switch pauses it on both sides;
- a reminder waits with its one-line preview; "Change it" makes a new rule with its words, which replaces it, and its page shows the new preview;
- a refusal ("Say what it should send you, in up to 2,000 characters.") is shown in the backend's words, and the card is taken away.

On the stand-in (no backend): tasks and templates as before, every trigger, a one-line stand-in preview, "Start it", and a stand-in run.

Found while checking:
- **the browser ran out of connections.** A browser keeps six connections to one server, and each event stream holds one while it's open. The rules store opened a stream for the list and another for a rule's runs; with the workspace's, the context's, the plugins' and the history's, that was six, and "Start it" waited for ever. Fixed in the app: one stream per store. Still five held open, leaving one for every other request (R-B3);
- a rule made on the page takes the editor's time, not one in its words ("every morning" with "Everything you save" runs on each save);
- a run's record says how many it sent, not what: the person sees "Sent 1 pick" and not the pick (R-B1, A-013 F34).

### What the backend should change

| # | Change | Why | Size |
| --- | --- | --- | --- |
| R-B1 | **What a run sent**, on its record or a run's page (the picks, the reminder's line), and its start line. | Today it goes to the bot's thread only; in the app a run is a count (A-013 F34). | Medium |
| R-B2 | **A `run` event** on the rules stream: a run started, asked, ended. | A run a schedule fired shows only when the page is opened again. | Small |
| R-B3 | **One event stream for the app** (`/app/events`, every kind, each event naming its store), or serve HTTP/2. | Five streams hold five of the browser's six connections to the server; two requests at once already queue. | Medium |
| R-B4 | **Change a rule's words or time** by making a new draft with a new preview, which waits for the YES again (a started rule: 422 today; a draft: 409). | The editor's Instructions and Repeats can't be used on the backend (A-013 F35, F37). | Medium |
| R-B5 | **A task runner** (search-loop A-045, Proposed). | The app offers no tasks on the backend (A-013 F33). | Large |
| R-B6 | **Templates** (`GET /rule-templates`): a few rules to start from. | The Templates tab is hidden while there are none (A-013 F36). | Small |
| R-B7 | **Keep what the editor chose** on create (`permission`, `access`, `notify`), or refuse it in words. | They're dropped without a word; the page then shows what was kept. | Small |
| R-B8 | **Take a title change on its own** when the same save's words or time are refused. | A change is taken or refused whole, so a new title sent with new words is lost (plan F10). | Small |
| R-B9 | **A chat for every rule** (3 Dec, the founders' decision on A-013 F34): what the rule sends lands there as turns, and the chat is listed with the person's chats (the rule's `chatId`; the chat's `flags` mark it as a rule's). | The person opens what a rule sent from the sidebar, not through the Rules page and a run's row. With R-B1. | Medium |

### What the app changed (3 Dec)

| A-037 row | Now |
| --- | --- |
| A rule that waits for its YES (`status: draft`) | Read as on hold, with its `statusNote`; its switch and "Run now" wait until it's started |
| A waiting rule's preview, `preview.text`; `previewSeen: true` on Start | "Before it starts" on its page: the preview, "Start it" (sends `previewSeen`) and "Change it" |
| Create takes seconds and can be refused in words | "Setting it up…" while it's made; "created" once kept, with "See its preview"; a refusal takes it away and says why |
| Create keeps only some fields | The page shows the rule as the backend kept it |
| One waiting rule a person | The list is read again after each create |
| Rule events at `/app/rules/events` | `VITE_RULES_LIVE=1`, one stream for the list and a rule's runs |
| "Run now" answers when the run is over; 409, 429 | "Running…" until it answers; a refusal's words on the page |
| No scheduled tasks | "New rule" on the backend; every "new task" makes a rule (`RULES_TASKS`, A-013 F33) |
| No templates | The Templates tab and "From a template" only when there are some (A-013 F36) |
| Four triggers refused | Not offered in the editor on the backend (`RULES_TRIGGERS`); a rule that has one still shows it |
| The Rules page's own address | `VITE_RULES_URL=<server>/app` |
| (Found here) a waiting rule can't be changed (409) | "Change it" makes a new rule with its words, which replaces it (A-013 F37) |
| Limits: a title of 120 characters, a text of 2,000 | A count under each field from 80% of its limit; Create waits while either is over (A-013 F38) |

### Still open on the app's side

| A-037 row | Why it waits |
| --- | --- |
| No change of a started rule's words or time (422) | The refusal's words are shown; R-B4, A-013 F35 |
| What a run sent; a rule's sends go to the bot's thread | R-B1, R-B9, A-013 F34 |
| No `run` event | R-B2; the runs are read when a rule's page opens, after "Run now", and when the window comes back |
| A change is taken or refused whole | R-B8 |
| Schedules cron can't say; `on_request` rules | Shown as the backend sends them; left off the page |
| A rule that adds to one of their apps is set up in a chat only | The chat's confirm card (page 1, C-B6) |

## 8. Search, boards, and what spans the app

The search (⌘K), the boards (what is on each one, saved to the server, and the three helpers its prompt asks), and what every page shares: the New page's recent cards, the backend's status, and sign-in. The backend serves `/app/search` (A-035), `/app/boards` (A-040: a board's record stays in the workspace, and what is on it is saved whole beside it) and `/app/board-agents` (A-048, Proposed, off without `MVP_BOARD_AGENTS=1`).

### What the app calls

| Call | App code | Setting | Backend | Checked |
| --- | --- | --- | --- | --- |
| `GET {search}?q=&kind=&limit=60` → `{hits: [{kind, id, snippet}]}` | `search/remote.ts` › `createHttpSearch`, from `useSearchHits` (⌘K) | `VITE_SEARCH_URL` = `…/app/search` | `rules_port.search`: the words of chats' turns, scroll sessions' searches, projects' descriptions and instructions, rules' text. A match in a title is left to the app. Newest first | Live |
| `GET {boards}` → `{boards}` | `boards/server.ts` › `createServerBoardStore` `list`, from the Boards page | `VITE_BOARDS_URL` = `…/app/boards` | A-040 | Live |
| `GET {boards}/{id}` → `{board}`, 404 when nothing is saved | `load`, when a board opens | as above | as above | Live |
| `PUT {boards}/{id}`: the whole board `{id, elements, links, settings, updatedAt}` | Every 15 s while it has changes, when it's left, and when the window is hidden (as `keepalive` under 60 kB) | as above | 404 until its record is in the workspace; 409 when a newer save is kept; 413 over 2 MB or 5,000 things | Live |
| `DELETE {boards}/{id}` | `remove` | as above | Served. Deleting the board in the workspace removes it too | Read |
| `POST /app/board-agents/route` → `{agent, …}` | `boards/router.ts` › `createHttpRouter`, from `useBoardAgent` | `VITE_BOARD_ROUTER_URL` | A-048: the cheapest model; a cap of 300 a day | Live (fake model) |
| `POST /app/board-agents/ask` → `{text, cites}` | `boards/answers.ts` › `createHttpAsker` | `VITE_BOARD_ASK_URL` | Every sentence's refs, quotes and figures checked; 40 a day | Live (fake model) |
| `POST /app/board-agents/propose` → `{summary, steps}` | `boards/proposals.ts` › `createHttpChanger` | `VITE_BOARD_CHANGE_URL` | Steps checked as the app checks them; nothing removes; 40 a day | Live (fake model) |
| A board's "find …" | `FEED_SEARCH`: `POST /app/feed-search` (page 2) | `VITE_FEED_SEARCH_URL` | The links-only search | Live |
| `GET /app/status` → `{ready, chat_core, serves, now}` | Not called | | Served | No |

**Sign-in:** none yet. Every request is one person's (`MVP_APP_HANDLE`) until the search-loop plan's step 7; see "What every page shares".

### Is it right?

Checked in a browser against the real routes (`app/e2e/backend/live-boards.cjs`, 21 checks). The harness answers the helpers with made-up models: "find …" is a search, a question is asked, anything else is a change. These work:
- the Boards page reads the saved boards; a new board has nothing saved until there's something on it, and a change is not sent on its own;
- a question goes to the router, then the ask helper, with the board's reading; the answer is shown with what it's about;
- a helper's refusal (its daily cap: 429 with a line) is shown in its words;
- a change goes to the change helper, and its proposal is shown and accepted;
- "find watercolor" goes to the feed search, and its results are shown for the words the router kept;
- leaving the board saves it once, whole; the server keeps the frame, the shape and the text;
- a device with nothing kept (its storage cleared) opens the board from the server's copy;
- ⌘K asks `/app/search` for the words, and lists a rule found by its words, with them;
- the New page's "Recent boards" are the person's two latest boards; a card opens its board, and "View all" opens the Boards page.

On the stand-in (no backend): boards on this device only, the device's own search, the stand-in helpers, and the seeded boards as the New page's recent boards.

Found while checking:
- **a rule waiting for its YES takes over the person's chats and searches** (X-B1). While a rule made on the Rules page waits for its YES (A-036), the backend doesn't ask the chat core for anything the person sends. The server's log says "chat core: not asked (open); today's bot answers", from `brainwire.not_eligible`, which counts the waiting rule as an open draft. Every feed search, and so a board's "find …", answers 503 "The search could not run just now". In the harness, a question in a new chat ("hello, what is new?") came back as a rule's preview ("Every day at 7am, I'll send 3 picks…"), and the waiting rule was replaced by one made from the chat. The made-up interpreter may be what read the question as a rule, so a real one may answer differently, but the chat core is skipped either way. Starting the rule ends it. The check now starts the rule it makes;
- **the New page's recent cards were the design's fixed examples**, even on the backend. Fixed in the app (A-013 F39);
- **a board saved from two devices: the last change wins.** The server refuses a save older than the one it keeps (409), and the app says so. But a device's next change is dated now, so its next save is kept and replaces the other device's work without a word (X-B4, A-013 F40);
- the search lists hits newest first, where the app expects best match first. It doesn't search what is on a board, and it lists a board as a chat (X-B2, X-B3).

### What the backend should change

| # | Change | Why | Size |
| --- | --- | --- | --- |
| X-B1 | **A rule waiting for its YES on the Rules page doesn't hold the chat core.** Only a YES asked in a chat waits for the next message in that chat. A rule made on the page waits for "Start it" (A-036), and every other chat and search goes on as usual. | Until it's started, every search answers 503 and every chat skips the chat core. A person who makes a rule and then searches finds nothing works. | Small |
| X-B2 | **Search what is on a board** (its text, notes, labels, and the titles of media the person owns), listed as `kind: "board"`. | Boards are on the server now (A-040). Today a board is listed as a chat, and only by its turns, which it has none of. | Small |
| X-B3 | **Best match first** in `/app/search` (more of the words, the words together, then newer). | The app lists the hits in the order they come. Today the newest record is first, however weak the match. | Small |
| X-B4 | **A save checks the copy it was made from**: the `updatedAt` of the copy the device last read or saved, sent with the `PUT` (a header or a field). A save made from an older copy is refused (409) with the server's copy, even when its own `updatedAt` is later. | Today the last change wins, and work done on another device is lost without a word (A-013 F40). | Small |
| X-B5 | **Read a media item's `itemId` or link in a board's reading** (`ReadItem`), so a title the person edited still reaches the helper. The app adds the field once the server reads it. | A-048: a title is passed only when it matches the person's own item; an edited title, or one cut short, is hidden from the helper. | Small |

### What the app changed (3 Dec)

| A-037 row | Now |
| --- | --- |
| What is on a board, saved whole: `PUT`, `GET`, `DELETE /app/boards/{id}`, `GET /app/boards` | `boards/server.ts`: every board is kept on the device and saved whole to the server every 15 s while it has changes, when it's left, and when the window is hidden. A board's record that isn't in the workspace yet (404) is tried again at the next point, up to four times. The board list is the server's and the device's together. A board opens from the newer copy; changes here that aren't saved yet win, and a blank copy on this device always loses. With `VITE_BOARDS_URL=<server>/app/boards` |
| To show a 409 or 413 in the server's words | A note on the open board: "This board isn't saved to the server: …" (`useBoard` `saveError`); a dropped connection is tried again quietly |
| The board's three helpers at `/app/board-agents` (A-048), and the `error` line of a 422 or 429 | `VITE_BOARD_ROUTER_URL`, `VITE_BOARD_ASK_URL` and `VITE_BOARD_CHANGE_URL`. A refusal shows its words under the prompt (built earlier, checked live here) |
| Search over what chats, projects, rules and sessions say | `VITE_SEARCH_URL` (built earlier, checked live here) |
| A board's record is kept as a board | Nothing new |
| (Found here) the New page's recent cards | "Recent boards": the person's two latest boards, from the workspace (on the backend and the stand-in alike), and "View all" opens the Boards page (A-013 F39, decided 3 Dec) |

### Still open on the app's side

| A-037 row | Why it waits |
| --- | --- |
| `GET /app/status`: ready or not, and what is served | What the app shows while the backend is starting or can't be reached is A-013 F41. Each page says so in its own words today |
| A save from an older copy | X-B4, A-013 F40. The note shows the server's words |
| A media's title reaches a model only when it matches | X-B5 |
| One person, named by a setting; no account name, plan or kept preferences | Sign-in (plan step 7). Model, effort and permission still reset on reload |
| At most 24 event streams, with no way to say whose a stream is | Sign-in, and R-B3 |

## 9. Demo accounts

Three made-up people (an art student, a markets researcher, a streamer), each a whole account as data in `app/src/demo/accounts/`, chosen in Settings › Demo (A-013 F52 to F56). With no backend, every store of the app starts from the chosen demo. For the backend, the demo is handed over as a person's data is:

- **Its history as exports.** `npm run demo:export` (in `app/`) writes, per demo, under `data/demo/<handle>/` (gitignored): an Instagram download in JSON (saved, liked, viewed, saved collections, in the `label_values` layout the importer reads), a YouTube Takeout (watch history, Liked videos, Watch later, playlists), the app's records (`app.json`), and what no importer reads yet (`waiting-for-importers.json`: Vimeo, TikTok, X, Twitch, Spotify, SoundCloud, articles, papers). `data/demo/people.json` has the lines for the backend's `people.json`.
- **What the person made, through the app's routes.** `npm run demo:seed -- <demo id>` with the backend serving that demo's handle (`scripts/dev.sh <handle>`) sends the two exports to `POST /app/imports`, then the workspace as `/app/workspace/changes`, each chat's turns (`PUT …/chats/{id}/turns/{turn}`), the boards (`PUT /app/boards/{id}`), the personal context (`/app/context/changes`, a change at a time), the rules (`POST /app/rules`, then a `PATCH` for status and what each may use), and the installed sources. Each part is sent on its own; what the backend refuses is listed and the rest goes on.

Chats asked in a seeded demo are answered by the backend from the library its importer built, with the demo's personal context and project memory, as anyone's are.

### What the backend should change

| # | Change | Why | Size |
| --- | --- | --- | --- |
| D-B1 | **Name who is served** in `GET /app/status` (`handle`, and the person's display name). | The app can't tell whether the backend serves the demo it has chosen; today Settings › Demo says to start the backend as that demo's handle, and trusts it. | Small |
| D-B2 | **A demo person per request** (later): with `MVP_DEMO_PEOPLE` listing the demo handles, a request may name one (`X-Demo-Person`), read-only for anything that sends or spends. | Switching demos needs a restart of the backend today. One server could show all three. | Medium |
| D-B3 | **Importers for the other sources** the demos use: Vimeo, TikTok, X bookmarks and likes, Twitch clips and follows, Spotify and SoundCloud, articles saved in a reading list (Instapaper, Pocket, a browser's), papers (Zotero, ResearchGate). Each from the person's own export or an official API (docs/04-intake.md). | Most of the markets researcher's and the art student's history is outside Instagram and YouTube; the backend searches only what an importer brought in. | Large (one at a time) |
| D-B4 | **Seed what only the backend writes** for a demo (`MVP_DEMO_SEED=1`, never for a real person): AI context lines with their evidence, past rule runs, scroll sessions and their digests, all marked as a demo's. | The app's routes only take what a person writes: an `ai` line, a run or a digest has to come from the backend, so a seeded demo starts without them (they come as the backend works). | Small |


## 10. The desktop app (search-loop A-063)

The app inside the Electron shell (`desktop/`), served on `digest://app`. Found in the frontend review of 17 Dec; the shell is the founders' A-063 work, so these are asked of it, not changed from the app.

### What the shell or backend should change

| # | Change | Why | Size |
| --- | --- | --- | --- |
| E-B1 | **Give YouTube's player a proper web address.** Requests from the window to `youtube.com/embed/` and `youtube-nocookie.com` carry a `Referer` (and the embed an `origin`) of a real https address for the app, set in the shell (`session.webRequest.onBeforeSendHeaders` for those hosts), since `digest://app` is not one. | In the desktop window every YouTube player shows "Video player configuration error, Error 153": YouTube refuses to play an embed whose page sends no usable referrer. Scroll sessions and answers can't play YouTube at all. Seen on the Electron check run of 17 Dec under xvfb; to be confirmed on a Mac. Decided by the user on 17 Dec as a backend/shell fix. | Small |
| E-B2 | **A frameless window**: the title bar hidden and inset on Mac (`titleBarStyle: 'hiddenInset'`, traffic lights beside the sidebar's top bar), and on Windows and Linux no system frame, with the app's own menu drawn in its top bar and following its theme. | The system title bar and Electron's default menu (File, Edit, View, Window) sit above a sidebar designed to be the top of the window, and stay light in dark mode. Decided by the user on 17 Dec. | Medium |
| E-B3 | **The window's name** from the app: the main window titled "Digestr" (the page's `<title>` is "Scroll Digest components"). | It shows in the taskbar and the window switcher. The user decided on 17 Dec to call the app Digestr everywhere for now. | Small |
| E-B4 | **The loading window in the app's colours, fonts and theme** (no white flash in dark mode; the `BrowserWindow` background follows the saved theme), with the logo and an animation the user will design; a placeholder until then. | It uses the system font and fixed light colours. | Small |
