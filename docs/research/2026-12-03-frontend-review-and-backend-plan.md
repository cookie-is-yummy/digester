# The app against the backend: review of 3 Dec 2026, and a plan

**Status:** a review and a proposal. Nothing here is built, and nothing here is accepted.
Where it and `docs/` disagree, `docs/` wins until an amendment is accepted.

## What was read

| Side | What | At |
| --- | --- | --- |
| App | Branch `claude/adoring-mendel-0juis3`: `app/src/backend.ts`, every store it builds, the screens, `app/README.md`, the branch's `docs/` | commit `c3dd747` |
| Backend | `experiments/mvp/channels/app.py`, `experiments/mvp/appstore/*`, `importjob.py`, `sessions.py`, `refresh.py` | `experiments/search-loop`, mvp72 |

The review was by reading code. Nothing was run against a live app.
Three things were not read and are marked "unverified" where they matter:
what the chat core puts in an answer, the names the picker table knows, and how a card's rating is kept across a restart.

The app branch has its own amendment numbers. They are written "app-branch A-0NN" here.

## How to read this note

Each finding went into one of four bins.

| Bin | Where it is |
| --- | --- |
| The app calls or sends something the server lacks, ignores or mishandles | Parts 1 and 2: the plan |
| The server has something the app has no shape for | Rows in [A-037](../amendments.md) |
| Neither side has it | Part 4 |
| A defect inside the app only | Part 5 |

A few findings have two sides. They have a plan item and an A-037 row, each naming the other.

## Summary

- **Most of the wired paths match.** Chat, turns, feedback, feed search, the workspace, the personal context, rules, search, imports, history and plugins answer in the app's shapes.
- **Eight things break or mislead on a path that is wired today.** All are small. Four need no amendment; four touch an accepted shape. Part 1.
- **Ten areas are missing on the backend.** Most need an amendment by both founders, and four need a new prompt with an eval. Part 2.
- **About forty gaps are the app's to close.** They are now rows in A-037.

## Part 1. Fixes to paths wired today

**Update, 3 Dec, later the same day.** F1 to F5, F7 and the status list of F8 are built (A-039, Accepted by both founders).
F2 was built as a refusal: the founders chose to keep boards on the device. F6 stays as it is, on the founder's word.
On titles: a card always has one, and "Untitled" is a fallback nothing reaches. A row with no title never becomes a card.

Each is one small commit with a test. None needs a new prompt, an eval or a live run.
F1, F5, F7 and F8 change no shape. F2, F3, F4 and F6 touch something an accepted entry fixed, so each needs a yes first.

| # | What goes wrong | Cause | Fix | Files | Amendment |
| --- | --- | --- | --- | --- | --- |
| F1 | A long chat stops working. Every send answers 413. | The app posts the whole `history` each turn. The server never reads it, but counts it against a 200 kB body cap. | Give `/app/chat` its own, larger cap. Read only `chatId`, `prompt` and `options`. | `channels/app.py` | None |
| F2 | A board made with the workspace on the server comes back as a plain chat. | `chat.create` keeps `kind` only when it is `scroll`. | Keep `kind: "board"` too. The record is the app's own (A-029). Add the word to `03-data-contract.md`. | `appstore/workspace.py` | Both: a word in the contract |
| F3 | A stopped or failed turn loses its answer. A dropped connection can lose or double one. | The app keeps its unfinished copy. The server then throws its own finished answer away. | When the app's copy has no answer, keep the server's finished turn and drop the app's copy instead. | `appstore/service.py` | Both: A-029 says the server's copy goes once the app keeps one |
| F4 | Some answers cannot be rated. The thumb lights, then snaps back. | Only an answer from the chat core gets a `response` id. Setup lines, commands and cap lines get none. | Send an id for every answer. Keep a rating of a code-made answer as a plain record. | `channels/app.py`, `appstore/service.py` | Both, if the rating is a new kept record |
| F5 | A prompt over 2,000 characters is cut without a word. The turn can then show twice. | The cut is silent. Turns are paired by exact prompt. | Refuse in words (413) above the limit, or raise the limit. Pair on the cut text. | `channels/app.py` | None |
| F6 | A find from outside the history reads "Open on Not from your history". | `siteName` carries that sentence. The app uses `siteName` as the site's name. | Send the real site name. Mark the find with a field of its own (`outside: true`). The app's side is an A-037 row. | `channels/app.py` | Both: a new field on a shape A-028 took from the app |
| F7 | "Show me more" can come back nearly empty. | Without a session, `exclude` is applied after the search's limit. | Skip excluded links before the limit, as the session path does. | `channels/app.py` | None |
| F8 | Small stale things. | `/app/status` lists five fewer things than it serves. The catalog names an icon the app has no glyph for. A card with no title is sent as "Untitled". | Refresh the list. Use a glyph the app has. Leave the title out when there is none. | `channels/app.py`, `appstore/plugins_port.py` | None |

Three more are choices, not defects. They are listed so nobody finds them again.

| # | Today | Possible change |
| --- | --- | --- |
| F9 | A scroll session's `model` and `effort` are not read, even with the pickers on. | Follow them for a search when `MVP_APP_PICKERS=1`. |
| F10 | A rule's `PATCH` is all-or-nothing. A title change sent with a refused field is lost. | Apply the allowed fields and say in words what was refused. |
| F11 | The server knows video lengths (the `video_info` stage) and sends none on a card. | Send `duration` on media and feed items. Thumbnails still need an agreed source. |
| F12 | A status line never carries `integration`, so the answer's "N integrations" never shows. | Send it when a step used a connector. |
| F13 | A chat's `flags` are never set, though the server knows which chat made a rule. | Set `rule` on that chat's record. |
| F14 | Deleting a project leaves its lines in the personal context. | Remove them with the project, or ask. |
| F15 | A rule's `templateId` is not kept. | Keep it, once templates exist (B8). |
| F16 | On "more", links are compared after trimming a slash only. A link can show twice. | Compare the links in one normal form. |

## Part 2. What the backend lacks

"Both" means both founders must accept an amendment first. "Live run" means the founder runs a paid check on their own machine.

| # | Area | What the app calls or expects | Amendment | New prompt and eval | Live run | Depends on |
| --- | --- | --- | --- | --- | --- | --- |
| B1 | Live events | Four streams: `{workspace}/events`, `{history}/events`, `{rules}/events`, `{plugins}/events` | Requester (no contract change) | No | No | Nothing |
| B2 | Scheduled tasks | A task is a rule with `kind: "task"`: a prompt an agent runs, calling only registered actions | Both | Yes | Yes | B1, B8 |
| B3 | Session digests | `GET {history}/sessions/{id}/digest` | Both | Yes | Yes | Estimated sessions (built) |
| B4 | Sessions measured by the app | A scroll session kept in the history under its chat's id | Both | No | No | App work first |
| B5 | Tracker | `POST {tracker}/history_stats`, `/history_day`, `/history_trends` | Both | No | No | Themes; estimated sessions |
| B6 | Projects reach the chat | `options.projectId`; instructions, files and the "use account memory" switch of a project | Both | Yes (a prompt change) | Yes | Nothing |
| B7 | Board helpers | Three addresses: a router, an asker, a changer. A store for a board's contents | Both | Yes, three | Yes | App-branch A-010 and A-011 |
| B8 | Rule triggers and runs | `deadline`; events `email.received`, `calendar.changed`, `session.ended`; "run now"; what a run sent | Both | No | No | B1 |
| B9 | Plugins for the actions | Integrations as plugins, with one list of action ids; sign-in to an outside service | Both | No | No | Step 7 |
| B10 | Account and settings | A person with each request; name and plan; usage and caps; kept preferences | Both (step 7) | No | No | Step 7 |

### B1 and B2 are one design: things that happen while nobody is asking

The founder's note: imports should send live events, tasks need something to run them, and the two are related.
Both need the same three parts.

| Part | What it is | Exists today |
| --- | --- | --- |
| A clock | Something that fires work at a time | Yes, for rules: the bot's rule ticker |
| A queue of work | Jobs that outlive a request | Partly: the import job and its stage rows |
| A way to tell the app | A stream per store | For the personal context only (`/app/context/events`) |

**B1, events.** Build the telling part first. It is the smallest and unblocks the most.
*Built on 3 Dec (mvp75, DESIGN 37.3z13), by comparing each store once a second instead of a bus.*
- One small in-process bus. A change to a store publishes a line; each open stream forwards it.
- Copy the personal context's stream: the same framing, the same cap of eight open streams.
- Events to send: a chat or project changed; a session or digest arrived; a rule or run changed; a plugin's step or an import's stage moved.
- An import stage already writes a row on every tick. Publishing there gives the plugin pages live progress.
- A browser's event stream cannot carry headers. Step 7 must settle how a stream says who it is for.
- Until B1, the four `_LIVE` settings stay off. With them on, the app gets 404 or 405.

**B2, the task runner.** This is the large one and it touches rule 6.
- The app's task: a prompt, a trigger, a list of allowed actions, and a permission mode.
- A run that wants an action outside the list stops and waits for allow once, always, or deny.
- In auto mode a checker approves actions that can be undone. Deletes and sends to others still ask.
- Rule 6 says a model proposes and code acts after the person's yes. A-035 refuses tasks for that reason.
- So the amendment must say what a standing "always allow" means, and what the checker is.
- It needs a new prompt, an eval set for it, and a cap per run and per day.
- Recommended order: events, then triggers (B8), then tasks.

### B3 and B4. Session digests, for old sessions and new ones

The founder's decisions of 3 Dec, recorded here:
- Digests should exist. Running them on old, imported sessions should be optional.
- Until then, an imported session shows what is known of it. That is already an A-037 row.
- Digests of new sessions need session data from a self-scroll. That has to be worked out first.

| Step | What | Notes |
| --- | --- | --- |
| 1 | Agree the digest's shape | The app has a draft shape (`app/src/history/`). The backend has none. Contract change. |
| 2 | A digest of one session | New prompt, new eval set. It reads the session's items and themes. Friends' posts stay counts only. |
| 3 | Old sessions, on request | One session at a time, when the person opens it and chooses to load it. A quota for each person. No import stage (the founder, 3 Dec). |
| 4 | New sessions | Needs B4. A digest is written shortly after a session ends. |

**Update, 3 Dec:** steps 1 to 3 are built as a prototype behind `MVP_DIGESTS=1` (mvp77, A-042 Proposed). The shape is the app's draft. The eval is ready and not yet run.

**B4, what a self-scroll must record.** The app measures nothing today.
It has no start time, no time per item and no player progress. It never calls the `PUT` the server already serves.

| Side | Needs |
| --- | --- |
| App | A start time, time per item, an end; then `PUT {history}/sessions/{id}` with the scroll session's id |
| Server | To join a scroll session's searches and its history session under one id. Today they are two stores |
| Server | To let a chat be linked to an imported session. Today a `PUT` to an `imp_` id answers 409 |
| Both | To agree whether a video seen twice is one item or two. The app's README says two; the server lists one |

**Update, 3 Dec:** the server's side of B4 is built as a prototype behind `MVP_SESSIONS_LIVE=1` (mvp78, A-043 Proposed).
A session runs, ends once after 30 minutes, and a chat can be tied to any session. The app's side is not started.

### B5. Tracker

The founder has said the Tracker comes later. This is what it will need.

- **Three read-only ops.** They belong in the processor: JSON in, JSON out. The app's request and response fields are listed in app-branch A-012.
- **One source for minutes.** The app multiplies a flat figure per kind. The server's sessions use real video lengths. Both must use `sessions-v1`, or the Tracker and History will not add up.
- **Words come from the server.** The app's HTTP store has no names for platforms or topics. Every bar and record needs its `label`.
- **Whole shapes.** The app checks four or five fields, then reads many more without a guard. A thin answer throws while drawing.
- **"Still adding" comes from the import job.** A source is `adding` while its import works. Topics are `pending` until the themes stage ends.
- **An address.** App-branch A-012 uses `/v1/history`. Here `/app/history` is the sessions. The ops need their own base.
- **A time zone.** The app sends none. The server must count days in the person's zone.
- **Friends' posts** stay counts only, as everywhere.
- **The entertainment notice** is a setting, a preset rule and a `session.ended` event. It needs B4 and B8.
- **Open question for the founders:** app-branch docs call YouTube's kind `streaming`; the app's mock says `social`.

**Update, 3 Dec:** the three ops are built (mvp80, A-046), at `/app/tracker`. The notice is not.

### B6. A chat's project

The app tells the person that a project's instructions start every chat in it. They do not.

| Kept today, not read by the chat | To reach the chat core it needs |
| --- | --- |
| `options.projectId` on a turn | To be read, and checked against the chat's own project |
| A project's instructions | A place in the prompt, a size cap, and the rule that they are the person's own words |
| A project's context files | A read tool or a cap. Uploaded files are data, not instructions |
| "Use account memory" off | The personal context left out for that chat |
| Lines about one project | To be read in that project's chats only |
| A line the chat writes | To be tagged with its project |

This changes the chat's prompt, so it needs an eval before and after.

**Update, 3 Dec:** built, run with `MVP_APP_PROJECTS=1` (mvp76, A-041 Accepted by both founders; A-040 too). The founder decided: the memory switch covers the context document only; history, search and the taste record get their own settings (B10). Step 7 moves to last; session digests (B3) are next.

Earlier note: built behind `MVP_APP_PROJECTS=1`. Plain texts are read; other files are named as not read. The eval is ready and not yet run: `python3 -m mvp.eval_ten --set project`.
It widens what reaches a model, so `07-privacy-and-safety.md` needs a line.
App-branch A-009 has budget caps for it (15 lines a section, 30 a project).

### B7. Boards

- The app posts to three addresses and none is served.
- Router: `{prompt, context, options}` in; `{agent, query | question | request}` out.
- Asker: `{question, reading, options}` in; `{text, cites}` out.
- Changer: `{request, reading, options}` in; `{summary, steps}` out. Steps are note, tie, frame, collect, label and tidy.
- The changer only proposes. The app applies the steps after the person's yes. That fits rule 6.
- Each is a new prompt with its own eval set.
- A board's contents live on the device only. A store for them is a contract change (app-branch A-010).
- App-branch A-011 proposes `/v1/boards/*` paths the app does not call yet. The two must be reconciled first.
- A board's search already works through `/app/feed-search`.

**Update, 3 Dec: app-branch A-011 read against what the app calls.** The founder chose A-011's shape. What is on a board is now saved (A-040).

| Point | A-011 | The app at `c3dd747` | For the server |
| --- | --- | --- | --- |
| Addresses | `/v1/boards/route`, `/ask`, `/propose` | Three addresses, each set on its own (`VITE_BOARD_ROUTER_URL`, `VITE_BOARD_ASK_URL`, `VITE_BOARD_CHANGE_URL`) | Any path works: `/app/board-agents/route`, `/ask`, `/propose`, clear of `/app/boards/{id}`. |
| Request | Carries `board_id` | Sends no board id: `{prompt, context, options}`, `{question, reading, options}`, `{request, reading, options}` | Take the reading as sent. |
| Answer | Adds `ai_run_id`, `proposal_id` | Reads `agent` and its text; `text`, `cites`; `summary`, `steps`. Extra fields are ignored. | Send A-011's fields; the app drops them today. |
| Verdict | `POST …/proposals/{id}/verdict` | Not called | Not built until the app calls it. |
| Errors | 402 and 422 carry a message to show | Shows only "The server answered N." | Send the message; an A-037 row for the app to show it. |
| A media item's id | `ReadItem` gains `item_id` | The board keeps each media's `url` and `itemId`; the reading sends neither, only title, source and excerpt | The server cannot look up a card, and cannot tell a friend's post by id. One more field on `ReadItem` settles it. |
| Friends' posts and private items | The server drops their titles | The app sends every title and excerpt | Until the reading carries an id, the server keeps a title or excerpt only when the title matches an item the person owns and may see. Anything else goes as kind and source only. |
| Checks | Refs read, kinds, lengths, 20 steps | The same, in `toRoute`, `toAnswer`, `toProposalForm` | Port the three checks; one repair try. |

Three prompts are new: the router, the asker and the changer. Each needs an eval set and a switch before it is on.

**Built, 3 Dec (mvp81, A-048 Proposed, off):** the router, the asker and the changer, with their eval sets. The asker has its own check of each sentence (refs, quotes, figures): the chat core's check could not follow a board.

### B8. Rule triggers and runs

| The app has | The server today |
| --- | --- |
| A `deadline` trigger | 422 |
| Events `email.received`, `calendar.changed`, `session.ended` | 422 |
| "Run now" | 422 |
| A run with its output, and a `waiting` state | A run is a count |
| Templates | An empty list |

`session.ended` needs B4. The mail and calendar events need a connector that can watch, which is B9.

**Update, 3 Dec:** "Run now" is built (mvp79, A-044). No trigger is free of something else. `deadline` is nearest: an item can carry a date phrase, but the trigger needs a new `when` in `RuleSpec` (both founders).

### B9. Plugins for what the actions already do

- The registry's action ids and the app's mock ids differ. Only `email.send` matches.
- Examples: `calendar.add` here, `calendar.create_event` there; `todoist.add` here, `todoist.create_task` there.
- Several server actions have no plugin at all: messages, the to-do list, the mailbox, the Mac helpers, a webhook.
- YouTube's own actions (unsubscribe, subscribe, playlists) have no place on a source plugin.
- The app's mock has sources the server has no importer for: TikTok, X, Pinterest, Reddit, Bluesky.
- First step: one agreed list of plugin ids and action ids. Then the server lists its real ones.
- Signing in to an outside service waits for step 7.

**Update, 3 Dec:** the list is drafted for the founders: [plugin and action ids](2026-12-03-plugin-and-action-ids.md), A-047 (Proposed).

### B10. Account, settings, usage

All of this rides on step 7 (sign-in).
- A person with each request, and with each event stream.
- A name and a plan for the account row. Today both are fixed text in the app.
- A usage view. Today a cap reaches a chat as one plain line.
- Kept preferences: model, effort, permission. Today they reset on reload.
- Screens for what only the test page sets: the privacy level, the taste record, links-only answers, the consents.

## The founder's answers of 3 Dec (later the same day)

One founder gave these. Each entry they lead to stays Proposed until both founders have said yes.

| Area | Answer |
| --- | --- |
| B6, a chat's project | Agreed. Instructions, files and the memory switch should reach the model. |
| B3, digests | The app's digest shape is good; additions may be tried. No import stage for old sessions: too expensive. One session at a time, on open, by the person's own choice, under a quota. |
| B4, sessions | A running session may show on the History page. It ends once about 30 minutes have passed with nothing new. |
| B8, triggers | Rule triggers and "run now" first. The ones that need something else come after. |
| B2, tasks | A valid request to use a tool or an integration is permitted whenever the auto-mode checker finds it not malicious. |
| B5, Tracker | Go ahead. |
| B7, boards | Follow the app branch's newer proposal (app-branch A-011), not the three addresses the app calls today. |
| B9, plugins | Make one agreed list of plugin and action ids. |
| B10, account | With step 7. |
| Order | The order below is agreed. |

**Update, 3 Dec:** B2 is written up as A-045 (Proposed), in three stages. Nothing is built. Stages 1 and 2 keep rule 6; stage 3 changes it.

**To flag on B2.** "Permitted whenever the checker approves" changes rule 6 ("code checks and acts … only after the person's yes").
It also drops the app's own line that deletes and sends to others still ask. That entry needs both founders, and a clear list of what the checker may never approve.

## The app's list of 3 Dec, row by row (app-branch A-013 and `docs/12-app-backend.md`)

The app branch listed what it needs from the server. Each row is here once, with where it stands.
"Built" names the milestone; `docs/amendments.md` A-037 says what the app must do for it.

| Row | What | Stands | Note |
| --- | --- | --- | --- |
| C-B1, S-B1 | Stop a turn or a search | Built, mvp83 | An explicit ask only. A closed stream stops nothing (A-039). |
| C-B2 | Which models the picker may offer | Built, mvp82 | `pickers` on `/app/status`. |
| C-B3 | A project's instructions, files and memory switch | Built, mvp76 | Off (`MVP_APP_PROJECTS`) until the consent text names it (W-B7). |
| C-B4 | The chat body's cap back down | Built, mvp85 | 1 MB. |
| C-B5 | `integration` on a step line | Waits | No chat step uses a connector yet. It comes with A-047's plugins. |
| C-B6 | `context` and `rule.confirm` events | Built, mvp83 | "Not now" leaves the rule waiting. |
| C-B7 | `Authorization` in CORS | Deferred | With step 7 (sign-in), which the founder put off. |
| C-B8 | Check an answer while it streams | Deferred | Large. The check works on the whole answer. |
| C-B9 | A source in the person's own words | Built, mvp83 | |
| C-B10, C-B11 | Web consent and settings for the app | Built, mvp82 | |
| C-B12 | The $20 daily cap, and usage | Built, mvp82 | |
| C-B13 | A permission request in the stream | Waits | No chat tool acts on an account yet, so nothing in a chat has a request to make. A task's run has one (mvp89), in the app's `RunRequest` shape; the chat's can reuse it once P-B9 gives it something to ask for. |
| S-B2 | A search reads `model` and `effort` | Said, not read | `pickers.search: false` tells the app. Read once the pickers are on. |
| S-B3 | `exact` on a search's `total` | Built, mvp90 | True once nothing more is left. |
| S-B4 | A further page under the fakes | Tests only | Not needed for the combined version. |
| S-B5 | A question about a paused item | Deferred | Needs A-017's video input and an eval. With H-B8. |
| S-B6 | The search's `query` with a seeded session's first answer | Built, mvp88 | On every search answer. |
| W-B1, P-B4 | Say which limit a 413 is | Built, mvp85 | |
| W-B2 | Keep a file only for an item that holds it | Not built | Small. |
| W-B3 | A chat's `flags` | Built, mvp84 | Worked out when the workspace is served. |
| W-B4 | Read PDFs | Deferred | A-041 says later. |
| W-B5 | All of a project's instructions | Built, mvp83 | 4,000 characters. |
| W-B6 | All of a project's lines, combined past 30 | Built, off (mvp96, `MVP_MEMORY_TIDY=1`) | Repeats are suggested for removal; nothing is rewritten. The founder runs `python3 -m mvp.eval_memtidy`. |
| W-B7 | Consent text for what is added to a project | Founders | Wording is the founders' call. |
| P-B1 | `authorization` on each plugin record | Built, mvp85 | |
| P-B2 | An import's `sources` written early | Built, mvp90 | Before the files are read. |
| P-B3 | Stage notes worded for the person | Built, mvp87 | No exception names; the operator's log keeps them. |
| P-B5 | A Takeout in parts | Deferred | Medium. Not needed for the first combined run. |
| P-B6 | One list of ids | Agreed; three listed, mvp91 | A-047, accepted 3 Dec. `email`, `calendar_link` and `todo` are served with their real actions under the agreed ids. `docs/06` waits for the co-founder's yes. |
| P-B7 | Two switches for a source | History switch built, mvp90 | The view leaves the source out, so every reader follows. Nothing is deleted. The plugin's own switch stays refused: a source has no sign-in to stop (P-B9). |
| P-B8 | Google's yes from the import card | Built, mvp83 | |
| P-B9 | The right to act on a YouTube account | Deferred | Google's verification of the write scope is not worked out. |
| P-B10 | A guide from the backend | Optional | The app keeps its own. |
| H-B1 to H-B3 | Digest flag, failures not counted, `failed` kept | Built, mvp82 | |
| H-B4 | A digest of a measured session | Built, mvp92, off unless `MVP_DIGESTS_MEASURED=1` | Its library items are the rows; outside finds are counted. The founder runs `eval_digest --measured` first. |
| H-B5, H-B9 | The person's own accounts | First slice built (mvp95) | Named by handle, used by the next import. No suggestion: the import never opens messages. A second account's own export is not built. |
| H-B6 | List a session's private items | Built, mvp82 | Friends' posts listed (app-branch A-014) changes rule 8: entry A-049 (Proposed here). |
| H-B7 | Don't import a session the app measured | Built, mvp88 | Left out of the list when it is read; raw and the built sessions stay. The Tracker still counts estimated sessions only, so a scroll is counted once there too. |
| H-B8 | The scroll's prompt tells two asks apart | Deferred | A router prompt and an eval. With S-B5. |
| T-B1 | Two topics never share a name | Built, mvp85 | The smaller bar reads "Name (2)". Merging the two themes is the processor's work, not done. |
| T-B2 | The entertainment notice | Not built | Large: a RuleSpec field and an action. Entry A-050 (Proposed here). After H-B7. |
| T-B3 | `theme_id` on a day's item | Built, mvp85 | |
| T-B4 | Time a real library | Founders | A run on their machine. |
| R-B1, R-B9 | What a run sent; a chat for every rule | Built, mvp84 | `runsChatId`; a run names its turn. |
| R-B2 | A `run` event | Built, mvp87 | `{type: "run", run}` when the newest run starts, waits or ends. A waiting run carries its `request` (mvp89). |
| R-B3 | One event stream | Deferred | Medium. Five streams work for one person. |
| R-B4 | Change a rule's words or time | Built, mvp84 | A new preview that waits. |
| R-B5 | A task runner | Stage 1 built (mvp86), off unless `MVP_TASKS=1` | A kept prompt and a time; the chat core runs it read-only; the answer is a turn of the task's chat. Stage 2 is built (mvp89), off unless `MVP_TASK_ACTIONS=1`: a run may ask to email its answer, and waits for a yes. Stage 3 waits for both founders. |
| R-B6 | Templates | Built, mvp83 | Three. |
| R-B7 | Keep what the editor chose on create | Built, mvp87 | Refused in words (422) when a rule cannot keep it. |
| R-B8 | A title change beside refused words | Built, mvp85 | |
| X-B1 | A rule waiting on the page holds no turn | Built, mvp83 | |
| X-B2, X-B3 | Search a board's contents; best match first | Built, mvp87 and mvp93 | `kind: "board"`. Hits with the words together come first, then hits with every word apart, newer first in each. |
| X-B4 | A board's save checks its base copy | Built, mvp83 | |
| X-B5 | A media item's id in a board's reading | Not built | The app must say which id it sends. It widens what a helper reads, so it goes with A-048. |

## Part 3. A proposed order

This does not reorder the plan of 2 Dec. Update, 3 Dec: the founder moved step 7 (sign-in) to last. Rows 1, 2 and 4 are built.

| Order | What | Why here |
| --- | --- | --- |
| 1 | Part 1: F1, F5, F7, F8 now; F2, F3, F4, F6 after a yes | Small. F1 to F4 lose a person's work |
| 2 | B1, events | Small. Unblocks live import progress and every "read again on focus" row |
| 4 | B6, projects reach the chat | The app already promises it |
| 5 | B3 steps 1 to 3, digests of old sessions | The sessions exist. Needs the shape agreed |
| 6 | B4, then B3 step 4 | Needs app work first |
| 7 | B8, then B2 | Triggers before tasks |
| 8 | B5, Tracker | The founder set it for later |
| 9 | B7, boards; B9, plugins | Each waits on an agreed list or shape |
| Last | Step 7, sign-in, with B10 | Moved to last by the founder on 3 Dec. B10 gains settings for history, search and the taste record |

## Part 4. Neither side has it

| Thing | In the app today |
| --- | --- |
| Attachments on a turn | A "+" button that logs a line |
| Dictation and voice mode | Buttons that log a line |
| "@" for connectors | Placeholder text only |
| Stop a turn | An abort on the app's side; no button, no cancel route |
| Retry, edit an earlier message, branch | A stub menu. The server would need to rewind its own thread first |
| Suggested follow-ups as buttons | Nothing |
| A generated chat title | The app cuts the prompt; so does the server |
| A reason with a bad rating | Nothing |
| Delete a history session | Local store only. The server answers 405 |
| Unread marks on chats | Nothing |
| Home's "recent sessions" cards | Two fixed lists |
| Plugin upload, a marketplace, a custom connector | Stubs |

## Part 5. Defects inside the app

These need no backend. They are here so the app's builder has one list.

| Where | What |
| --- | --- |
| Tracker | Polling stops for good after one failed poll while numbers are on screen |
| Tracker | A pending "channels" section is drawn but does not keep the poll going |
| Tracker | An unknown media kind throws while drawing a day |
| History | A failed "load older" is silent |
| History | The digest is asked for again on every focus |
| Self-feed | A newer search does not abort the older request. The server answers one at a time, so the new one waits |
| Rules | The editor says the Plugins page "comes later". It exists |
| Chat | The permission picker promises more than the server does (see A-037) |
| Board helpers | The three never read an `{error}` body |

## What is still unverified

- What the chat core writes for setup lines and rule previews, and so how much the missing line breaks matter.
- Which model and effort names the picker table knows.
- Whether a card's rating outside a kept session survives a restart.
- How the app draws a session with no listed items.
- What an events request for the workspace or history really answers. It falls through to the older web channel.
- Whether the app parses a plugin's `installedAt` as the server writes it.
