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
| 4 | Plugins and imports | To do | |
| 5 | History (sessions, digests) | To do | |
| 6 | Tracker (app-branch A-012, accepted; search-loop plan B5) | To do. It moved up once A-012 was accepted | |
| 7 | Rules | To do | |
| 8 | Search (⌘K), boards (search-loop A-040, proposed), and what spans the app (status, sign-in) | To do | |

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
| **Live events** | Server-sent events at `{store}/events` for the workspace, history, rules, plugins and context (mvp75). At most 24 streams at once. | Each store listens only with its `VITE_*_LIVE=1`. |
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
| C-B6 | **An event for a rule waiting for a YES, and one for a context change, in the stream.** | The app can then show a confirm card and a note under the answer (A-037 rows). | Small per event, after the shape is agreed |
| C-B7 | **Allow `Authorization` in CORS** at sign-in. | The browser won't send it otherwise. | Small, with step 7 |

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

### Still open on the app's side

| A-037 row | Why it waits |
| --- | --- |
| Word-by-word reveal of a whole answer | A-013 F7. The answer comes whole after code's check |
| A note under an answer for what it changed in the personal context | A-013 F3, and a stream event (C-B6) |
| A confirm card for a rule waiting for a YES | A-013 F2, and a stream event (C-B6). The YES is typed |
| A Stop button | A-013 F1, and a cancel (C-B1) |
| Web lookup consent, the privacy level, the taste record, links-only answers | A-013 F4, F5. Only the test page has them, and their endpoints are the test page's |
| A daily spend cap | A-013 F6. One line in the chat is enough until a usage view (search-loop B10) |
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

### What the app changed (3 Dec)

| A-037 row | Now |
| --- | --- |
| Sessions kept on the server | Each search names its session and search. Opening a session reads it back (`feed.open`) and shows its latest search as left; nothing kept, or no backend: it searches again. The start screen's "Scroll sessions" are the workspace's latest two, not stand-ins |
| `more` | Asked for at 80% through what's shown (`FEED_MORE_AT`), while the backend says there's another page and a page brings something new; two failures in a row stop it. The end offer waits until there are no more pages |
| A thumb already given (`feedback`) | Shown as given on a reopened session (`useSuggestionFeedback` › `seed`), unless rated again here since |
| `total` is the links returned | "24+ results" while more may come |
| A search's step lines | On a reopened running search, the latest step line shows in the bar and in the middle of the page, read every 1.2 s, its time counting from the search's `at` |
| The creator, `source` | After a video's title, muted, unless the title names it already. History's cards wait for section 5 |
| The server's words | A refusal's words show in place of the results. A search that found nothing shows `message`, else "Nothing you’ve watched or saved matched that." |

### Still open on the app's side

| A-037 row | Why it waits |
| --- | --- |
| `fromChatId`: a session started from a chat's answers | A-013 F8. The call is one field on the first search |
| A self-scroll measured and sent to History (`PUT /app/history/sessions/{id}`) | Section 5 |
| "View all" scroll sessions | A-013 F9. Goes nowhere yet |
| Asking about the results (the box under the feed) | A-013 F10. Logs a line. It needs the chat to take a session's results as its subject (search-loop plan) |
| The model and effort pickers under the scroll box | A-013 F11. The backend doesn't read them for a search (S-B2) |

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

### What the app changed (3 Dec)

| A-037 row | Now |
| --- | --- |
| Send the chat's `projectId` with `chat.create` before its first message | A chat's messages wait for the workspace's changes made so far to be sent (`afterReady` in `chat/transports.ts`, at most 3 s), so the server knows the chat and its project first |
| Caps: show the server's words on a 409 or 413 | A refused workspace change is taken back and its words shown in a toast; the same for a file that couldn't be kept. The Context page already shows its own |
| (Found while checking) A change over 1.2 MB | A large add (a folder of texts) is split into changes under 1 MB, in order (`inParts` in `useWorkspace`) |
| (Found while checking) A file kept for a refused item | Files are sent once the add has landed, only for the items the server kept (`settled()` answers with the confirmed snapshot) |
| Evidence marked `verbatim: true` | In the evidence type, and kept through edits. How to show it: A-013 F17 |
| The personal context, `VITE_CONTEXT_URL`, `VITE_CONTEXT_LIVE` | Were in place. Checked live |

### Still open on the app's side

| A-037 row | Why it waits |
| --- | --- |
| Say only plain-text files are read, and only 30 of a project's lines | A-013 F13, F14, F15 |
| Lines that end after a week (`expiresAt`): an "ends on" label | A-013 F18. An ended line is already hidden |
| The consent text that names project text | A-013 F16, with onboarding |
