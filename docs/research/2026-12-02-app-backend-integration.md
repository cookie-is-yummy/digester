# The app and the backend: what is connected, 2 Dec 2026

The app lives in `app/` on the branch `claude/adoring-mendel-0juis3`. This backend lives on `experiments/search-loop`.
The app reads each store from a URL of its own (`app/src/backend.ts`). With no URL a store stays on the device.
This note says which of those URLs the backend now answers. It is a prototype under amendment A-028 (Proposed).

## How to run the two together

Start the backend with the app's routes on. Use a handle of `people.json`.

```bash
MVP_APP_API=1 MVP_APP_HANDLE=<handle> MVP_BRAIN=1 MVP_SMART=1 python -m mvp.bot --channel web
```

Put these lines in `app/.env.local`, then run `npm run dev` in `app/`.

```bash
VITE_CHAT_URL=http://127.0.0.1:8765/app/chat
VITE_FEEDBACK_URL=http://127.0.0.1:8765/app/feedback
VITE_FEED_SEARCH_URL=http://127.0.0.1:8765/app/feed-search
VITE_SUGGESTION_FEEDBACK_URL=http://127.0.0.1:8765/app/suggestion-feedback
VITE_WORKSPACE_URL=http://127.0.0.1:8765/app/workspace
```

The person must have agreed to the consent text first. A new person meets it, and the setup, in the app's chat.
The app must be opened at `http://localhost:5173` or `http://127.0.0.1:5173`. Other addresses go in `MVP_APP_ORIGINS`.
The test page at `http://127.0.0.1:8765/chat` still works beside it.

## Each store of the app

| Store of the app | Setting | State | Note |
| --- | --- | --- | --- |
| Chat answers | `VITE_CHAT_URL` | Served | Server-sent `ResponseEvent`s. The answer arrives whole, after code's check. |
| Answer ratings | `VITE_FEEDBACK_URL` | Served | Reaches the thumbs record. `null` takes the rating back. |
| Self-feed results | `VITE_FEED_SEARCH_URL` | Served | The links-only mode for one turn, asked of the chat core directly. |
| Self-feed ratings | `VITE_SUGGESTION_FEEDBACK_URL` | Served | By the `id` the search returned for the card. |
| Projects, chats, context items | `VITE_WORKSPACE_URL` | Served (A-029) | Kept in a SQLite file beside the bot's store. No live events. |
| Context files | defaults to the workspace's | Served (A-029) | Kept whole, on this computer. Not read by the chat core yet. |
| Chat turns | defaults to the workspace's | Served (A-029) | A reopened chat draws its kept answer and asks nothing again. |
| Personal context page | `VITE_CONTEXT_URL` | Not built | The backend has its own context document; the two must become one. |
| Search | `VITE_SEARCH_URL` | Not built | The backend has the search; the draft's shape is not agreed. |
| History sessions and digests | `VITE_HISTORY_URL` | Not built | Waiting on the contract. |
| Rules and tasks | `VITE_RULES_URL` | Not built | The backend has rules; the shapes differ. |
| Plugins | `VITE_PLUGINS_URL` | Not built | Nothing like it in the backend. |

## How one answer becomes the app's events

| Event of the app | Where it comes from |
| --- | --- |
| `chat` | The chat's id. A new chat gets an id and a title made by code from the message. |
| `status` | The turn's step lines, in code's words. Each is closed when the next starts. |
| `response` | An id this server can map to the run. It is what a rating names. |
| `text`, `paragraph` | The checked answer's blocks: the lead, then each point. |
| `cite` | The sources each block rests on. A link when there is one, else a "personal" note. |
| `media` | Each card of the answer: a video, a reel, or a page from outside. |
| `done`, `error` | The end. A turn with no answer ends with a plain error line. |

## Chat and the self-feed are handled differently

| Request | Who reads it | Why |
| --- | --- | --- |
| A chat message | The handler, like any message. Consent, the setup and commands answer it too. | Chat is the person talking to the bot. |
| A self-feed search | The chat core only, in links-only mode. | A search box's words must never act as a command. |

A search for "delete my data" or "stop" is searched for. If the chat core cannot take it, the reply is a 503.

## Where the two do not fit yet

| Gap | Today | What is needed |
| --- | --- | --- |
| Sign-in | The app sends no identity. The server answers for one configured person. | Sign-in, then a person per request. |
| Streaming text | The app can draw text as it comes. The server sends it after the check. | A decision: the app's text cannot be taken back. |
| Model, effort, permission | Sent by the app, ignored. The backend's own setting stands. | A mapping to the backend's model list. |
| The app's `history` | Ignored. The server keeps its own thread for each chat. | Nothing, unless chats must survive a new server. |
| Old chats | The app draws a kept chat. The model's own thread for it starts fresh after six hours. | The chat core reading kept turns: a prompt change. |
| A chat reopened while its answer is still coming | Shows nothing until it is opened again. `GET …/turns` lists it under `running`. | The app reading the turns again. |
| A reopened scroll session | The app runs its search again. The server can now answer from what it kept (A-030). | The app sending `sessionId` and `searchId`, and reading the session on opening. |
| Project instructions and context files | Stored, not read by the chat core. | A prompt change with an eval. |
| "The second one" across chats | The last answer on record is the last chat's. | Per-chat last answers. |
| Outside results in the self-feed | Only when the app asks and the person consented to web lookup. | The app shows no consent screen yet. |
| Panels only the test page has | Privacy, taste, the context document, the links-only switch. | Screens in the app, and endpoints for them. |
| Thumbnails and durations | The server sends none. The app fills what it can from the link. | An agreed source for them. |
| The self-feed's `total` | The number of links returned, not of all matches. `exclude` is applied after the search. | A search that pages. |
| A message on the test page during an app request | Not taken: it would be joined to the app's. | One front at a time, or a queue. |
| Things that are the person's, not a chat's | The context document and the thumbs record are read by every chat. | A decision, if chats should differ. |
| Self-feed card rating ids | Kept for a search made with a `sessionId`. Held in memory for one made without. | The app sending `sessionId`. |
| Amendment numbers | Both branches have A-001 to A-009 with different content. | One list before the branches merge. |

## What the app has to change for kept scroll sessions (A-030)

The server side is built. The app sends none of this yet. A request without these fields works as before.

| In the app | Change |
| --- | --- |
| A search | Send `sessionId` (the session's chat id) and a `searchId` the app makes. |
| Opening a session | `GET /app/feed-search?sessionId=…` and draw the kept searches. Send no search. |
| A second search in a session | Send it with the same `sessionId` and a new `searchId`. Keep the earlier search above it. |
| Scrolling past the end | Send `{sessionId, searchId, more: true}` and append `items`. Stop when `more` is false. |
| "More like this" after that | A new search with those words in the same session. The server knows the subject. |
| A chat made into a session | Create the session's chat record, then send `{sessionId, searchId, fromChatId}` with no query. |
| A session opened while a search runs | `running` lists it. Read again until it is under `searches`. |
| A chat opened while its answer is coming | `GET …/turns` lists it under `running`. Read again until the turn is there. |
| A thumb already given | Each kept item carries `feedback`. |

## What was checked

| Check | Result |
| --- | --- |
| Tests with a fake model (`mvp/tests/test_brain_r61_app_api.py`) | 14 pass. |
| The start command above, on a made-up library with no keys | The routes answer; a page of another site gets 403. |
| A second chat | The model's request holds no word of the first chat. |
| The real app in a headless browser, made-up library, fake model | A checked answer, its citation chip, its card, settled status lines. |
| Ratings from the real app | A thumb on an answer and on a self-feed card each reached the record. |
| The self-feed from the real app | Three cards from a links-only search. |
| The workspace from the real app | A chat and its turn were kept. After a reopened store and a reload, no new chat request was sent. |
| A rating after that restart | It reached the record. |
| Kept scroll sessions (`mvp/tests/test_brain_r63_sessions.py`) | Paged until dry with each match once; kept across a restart; a thumb after it; a session from a chat. Not driven from the app, which sends no session id yet. |
| Leaving a chat, or reloading, while its answer is on the way | The app kept nothing. The server kept the answer; it was drawn on return with no new request. |
| The server stopped and started as a process | A project, a chat, a turn and a file were read back. |
| Projects, pins, order, files from the real app | Not driven in the browser. Tested over HTTP against the app's own rules. |
| A live model | Not run from here. |

## Merging

The app branch has `app/` and no `experiments/`. This branch has `experiments/` and no `app/`.
`AGENTS.md`, `CLAUDE.md` and `docs/` exist on both and differ; they need a merge by hand.
This checkout holds only part of the history, so a trial merge was not run.
