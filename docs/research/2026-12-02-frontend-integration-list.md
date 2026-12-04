# What the app has to integrate, 2 Dec 2026

The founder asked for this list on 2 Dec 2026. It says what the app must build to use what the backend now serves.
The backend side is on `experiments/search-loop`. The app is on `claude/adoring-mendel-0juis3` and was not edited.
How to run the two together is in [2026-12-02-app-backend-integration.md](2026-12-02-app-backend-integration.md).

## The four pieces, in short

| Piece | Backend | App |
| --- | --- | --- |
| Progress while an answer loads | Built. Two small additions were needed (below). | To build, for reopened chats and for scroll searches. |
| Scroll up to the previous search, load more | Built (A-030). | To build. The app sends no session id yet. |
| Citations that accumulate | Fixed on the server. | Nothing required. One optional step for old turns. |
| Personal context (Memory) | Built (A-031). | Two settings lines. Nothing else required. |

## 1. Progress while an answer loads

The answer's words still arrive whole, after code's check. Progress is the turn's step lines, in code's words.
They are the same lines a chat's stream sends as `status` events.

| Case | What the server gives | What the app does |
| --- | --- | --- |
| A chat, stream open | `status` events as each step starts and ends. | Draw them as they come. This works today. |
| A chat opened while its answer is coming | `GET /app/workspace/chats/{id}/turns` lists it under `running`. | Draw the prompt and its steps. Read again until `running` is empty. |
| A scroll search in a session | `GET /app/feed-search?sessionId=…` lists it under `running`. | Read it while the `POST` is pending. Draw the steps above the empty feed. |
| A scroll search with no session id | `GET /app/status` has `now`. | Read `now.steps` while the `POST` is pending. |

The shapes.

| Field | Meaning |
| --- | --- |
| `running[].prompt` or `running[].query` | What was asked. |
| `running[].at` | When it was asked. |
| `running[].state` | `running`: being answered now. `waiting`: behind an earlier request of the same person. |
| `running[].steps` | The step lines so far, oldest first. Empty while `waiting`. |
| `now` in `/app/status` | `{id, kind, steps}` for the request in hand, else `null`. `kind` is `chat` or `session`. |

Notes for the app.

- Read again about every 1.5 seconds. Stop when the turn or the search is listed as kept.
- The last step line is the one under way. The earlier ones are done.
- One request runs at a time for a person. A second one waits, and says so.
- There is no percentage. A search runs two to five steps; show the lines, not a bar.
- Checked with a search held at its grading step: `running[0].steps` and `now.steps` held the lines so far.
- Text that appears word by word is the app's own effect. The server sends the checked answer in one piece.

## 2. Scroll up to the previous search, and load more

A request without these fields works as before, and nothing is kept for it.

| In the app | Change |
| --- | --- |
| A search | Send `sessionId` (the session's chat id) and a `searchId` the app makes. |
| Opening a session | `GET /app/feed-search?sessionId=…` and draw the kept searches. Send no search. |
| A second search in a session | Send it with the same `sessionId` and a new `searchId`. Keep the earlier search above it. |
| Scrolling up past the top of a search | Show the search before it, from the same `GET`. No request is needed. |
| Scrolling past the end | Send `{sessionId, searchId, more: true}` and append `items`. Stop when `more` is false. |
| "More like this" after that | A new search with those words in the same session. The server knows the subject. |
| A chat made into a session | Create the session's chat record, then send `{sessionId, searchId, fromChatId}` with no query. |
| A session opened while a search runs | `running` lists it, with its steps. Read again until it is under `searches`. |
| A thumb already given | Each kept item carries `feedback`. |

The shapes.

| Request | Body or answer |
| --- | --- |
| `POST /app/feed-search` | As today, plus optional `sessionId`, `searchId`, `more`, `fromChatId`. |
| Its answer, with a `sessionId` | `{searchId, total, items, more}`. For `more`, `items` holds only the new links. |
| `GET /app/feed-search?sessionId=…` | `{sessionId, searches: [{id, query, options, at, items, total, more, fromChatId?}], running: […]}`. |
| An item | `{id, url, title, source?, feedback?}`. |

Limits to design around.

- A session holds up to 200 searches, and one search up to 600 links.
- One search pages through about 300 ranked items. After that `more` is false.
- Finds from outside the library do not page.
- A search or page that fails answers 503 and keeps nothing. The same ids can be sent again.
- A chat's id is refused as a `sessionId`.

## 3. Citations

What was wrong: the server sent every source as a chip of its own. The app's chip is made to hold a site's sources.
So an answer showed "youtube", "youtube", "youtube" where the design shows "youtube +2".

| Now | Detail |
| --- | --- |
| One chip for each site, after each block | Its `sources` are that site's links, in the order first named. |
| One chip for what is known about the person | All personal sources of the block share it. |
| Each source once in a block | A link named twice is sent once. |
| Short links | `youtu.be` counts with `youtube.com`, as the app's own site table has it. |
| Limits | Eight chips after one block. Thirty sources in one chip. |

The app needs no change. Its "Sources" list already counts each source once across the answer.
Turns kept before this fix still hold one chip per source. The app may regroup them when it draws, by site.
Checked in the real app: an answer citing three YouTube links drew one chip, "youtube +2", and "3 sources".

This is the reading taken of "accumulate": the sources of one site add up in one chip.
If something else was meant, such as sources carrying over between answers, it is not built.

## 4. Personal context (Memory)

The backend now keeps the context in the app's own shape and serves the app's own endpoints.
Add these lines to `app/.env.local`.

```bash
VITE_CONTEXT_URL=http://127.0.0.1:8765/app/context
VITE_CONTEXT_LIVE=1
```

| What happens then | Detail |
| --- | --- |
| The context page reads and saves on the server | Lines, the person's own text, never-mention, suggestions, settings, history, backups, restore. |
| A chat writes a line | It appears on the open page at once, marked "Inferred", with the chat as its evidence. |
| The page starts listening | The stream's first event is the context as it is, so nothing is missed in between. |
| The person's own words, kept from a chat | A line with provenance `stated`. It is the AI's line until they confirm or edit it. |
| The assistant wants to change one of their lines | A suggestion on the page. Their line stays until they accept. |
| A line typed on the page | The next chat message reads it. |
| Never-mention | A new entry removes the AI's lines it covers. Nothing covered reaches the model. |

Things the app could add later. None is required.

| Idea | Why |
| --- | --- |
| A note under an answer: "Added to your context" | The server knows what a turn changed. It is not in the stream yet; ask for an event. |
| A line about one project | The page can tag one. The chat core does not read project lines yet. |
| A small "ends on" label | Lines the chat core writes as recent end after a week. `expiresAt` holds the time. |

## 5. Still open on the app's side from earlier

These are unchanged and are listed in the integration note: sign-in, the model and effort pickers, the permission mode,
thumbnails and durations, and one list of amendment numbers before the branches merge.
