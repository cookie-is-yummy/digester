# 14 · What is broken and what is missing (11 Dec 2026)

One list of what stops the app working today, and of what a person can see or press that does nothing yet.
It is a snapshot. When a row is fixed, take it out. [A-037](amendments.md) stays the standing list of what the app lacks for the backend.

## How this was checked

| Check | What it covers | Result on 11 Dec |
| --- | --- | --- |
| The backend's tests | Backend logic, with fake models | See "Test results" at the end |
| `scripts/check-combined.sh` | App and backend together in a browser, fake models, made-up library | See "Test results" |
| Three demo accounts through the real importer | Exports, the import card, the seed script | Two of three imports failed; see section 1 |
| Reading every page of the app | Which controls do nothing | Section 2 |
| Reading every `/app` route | What the server refuses or lacks | Sections 3 and 4 |

"Read" means found in code, not seen running. Rows marked *(read)* were not run.

## 1. What stops something working today

| # | Issue | Effect | End | Fix | State |
| --- | --- | --- | --- | --- | --- |
| 1 | A library with both Instagram and YouTube needs `r7/router.npz`. The file is in no repo; it exists only in a founder's private data. | On a fresh computer the import fails at "Building the search". Two of three demo accounts fail this way. | Backend | Keep the file in the repo, or build a fallback. A founder decides (section 5). Until then: a computer imports both platforms only if a library in `people.json` holds the file. | Open |
| 2 | An Instagram export without its followers file refused a YouTube export sent with it. | Nothing came in from either file. | Backend | The YouTube export is now read; the person is told why Instagram was left out. | Fixed 11 Dec |
| 3 | The demo accounts' Instagram export had no followers file. | Every demo Instagram import was refused. | App | The demo export now writes two empty files. To carry to the app branch. | Fixed here 11 Dec |
| 4 | The import card said "not an export this can read" for a missing followers file. | The person could not tell what to do. | Backend | The card names the refusal. | Fixed 11 Dec |
| 5 | `scripts/dev.sh` gave up when the backend answered 503 in its first seconds. | On a busy computer the app never started. | Scripts | It now waits 15 seconds before believing a 503. | Fixed 11 Dec |
| 6 | Consent had to be typed in a chat before search, imports and rules worked. | A new person saw errors on every page. | Both | `MVP_CONSENT_ASSUMED` ([A-053](amendments.md)). The real fix is onboarding (section 3). | Worked around 11 Dec |
| 7 | The stop button ends the browser's request only. Nothing calls `POST /app/chat/{id}/cancel`. *(read)* | The turn keeps running and is paid for. The next message can wait behind it. | App | Call the cancel route from the chat and the scroll-session search. | Chat: fixed 14 Dec (mvp102). Search: the app has no stop control yet; the wiring waits for one. A new prompt sent over a running answer still does not stop the old turn on the server |
| 8 | "New task" makes a rule on the backend. `RULES_TASKS` is off whenever a rules address is set (`app/src/backend.ts`). | Scheduled tasks cannot be made from the app, though the server has them (`MVP_TASKS`). | App | Lift the gate and send `kind: task`. | Fixed 14 Dec (mvp102): `VITE_RULES_TASKS=1`. A task keeps its model. A task set to run on a save is still refused in words |
| 9 | A project's instructions and files are saved but not read by its chats. `scripts/dev.sh` does not set `MVP_APP_PROJECTS`. | A project changes nothing about an answer. | Scripts | The switch is on in `scripts/dev.sh`, on A-053's terms. | Fixed 14 Dec |
| 10 | The model and effort pickers were shown and ignored. | A choice in the picker did nothing. | Both | On in `scripts/dev.sh`: Opus (Medium at most), Sonnet, Haiku. The two stand-in older models are gone. | Fixed 14 Dec |
| 11 | The app never measures a scroll session. `saveSession` is called only by the preview page. *(read)* | History shows only sessions worked out from an import. | App | Measure in the feed, then `PUT /app/history/sessions/{id}`. | Fixed 14 Dec (mvp103) for the app's own feed: `useSessionTracker`, `VITE_SESSIONS_TRACK=1`. Other sites and the desktop app are not measured. Since 15 Dec the time is measured, not estimated, and stops when the scroll is not watched ([A-057](amendments.md)) |
| 12 | With no Claude key the older bot answers every chat. | Answers are far weaker and no page says why. | Config | Set the key. `/app/status` could say which model answers. | Open |
| 13 | Without mail settings an email is written to a folder on the server. *(read)* | The app reads as "sent" and no mail arrives. | Backend | Say "not sent: mail is not set up" on the run. | Open |
| 14 | Five live streams stay open on HTTP/1.1. *(per docs/12)* | One browser connection is left for everything else; pages can stall. | Both | One `/app/events` stream, or HTTP/2. | Open |
| 15 | The demo seed is refused 16 to 20 times an account. | Demo rules, tasks and plugins are missing on the backend. | Both | See the table below. | Open |
| 16 | A-037 says both "not built" and "built" for cancel, tasks, templates and tracker numbers. | The standing list cannot be trusted row by row. | Docs | One pass to remove rows the app now has. | Open |

**What the demo seed is refused for** (three accounts, 11 Dec):

| Refusal | Times | What is missing |
| --- | --- | --- |
| "There is no such plugin." | 7 to 11 | The backend knows two sources and three integrations. The demos install more. |
| "A task on this server only reads for now" / "takes no actions yet" / "reads your history only" | 3 to 5 | Task actions and connections ([A-045](amendments.md) stages 2 and 3; `MVP_TASK_ACTIONS` is off). |
| "A task runs at a set time, on a schedule, or at random times." | 1 or 2 | Event and deadline triggers for tasks. |
| "Notifications for a rule / a task are not built yet." | 1 | Any notice in the app or on a phone. |
| "A rule cannot run on that yet…" | 0 or 1 | Triggers on email, calendar, a deadline or a session's end. |
| "That time has already passed" / "did not read as something to send" / "waiting for its YES" | 1 to 3 | The demo's own data: a fixed date that is now past, and wording the interpreter does not read. For the app branch. |

## 2. The app, page by page: what does nothing yet

Status: **no-op** does nothing; **hidden** is not shown on the backend; **no screen** means the server has it and the app has no place for it; **stand-in** shows fixed text.

### The shell

| Feature | Status | Needed |
| --- | --- | --- |
| Addresses for pages | None. The page is kept in memory; a reload returns to the start. | A router, and the open page in the address |
| Back and Forward | Back works only inside Rules and Plugins. Forward is always off. | Navigation history |
| Sign-in, account name, plan, email | Stand-in constants | Section 3 |
| Log out | A notice: "nothing to log out of yet" | Sign-in |
| About, Privacy policy, Terms | A notice: "That page isn't written yet." | The pages |

### Chat and the prompt box

| Control | Status | Needed |
| --- | --- | --- |
| Stop | Also stops the turn on the server (14 Dec) | Issue 7 |
| "+" (add files, plugins and more) | no-op | An attach menu and an upload route for a chat |
| Dictation, Voice mode | no-op | Speech in the browser, then a route if it is ours |
| Answer "More" | no-op | A menu |
| Permission picker | Manual and Auto are read by the server | Nothing |
| Project picker: "Add folder", "Filter projects" | no-op | A desktop shell; a filter |
| A permission question inside a chat | Not built on either end | A permission event in the chat stream (docs/12 C-B13) |

### Sidebar and search

| Control | Status | Needed |
| --- | --- | --- |
| "Filter chats" | no-op | A menu |
| "View all" chats | no-op | A chats list page |
| Search that fails on the server | Quietly keeps the local results | Say that the server's results are missing |

### Projects and Context

| Control | Status | Needed |
| --- | --- | --- |
| Instructions and files reaching the chat | Saved, not read | Issue 9 |
| "Link local folder" | no-op | The desktop app |
| The link to personal context in a project's instructions | no-op, though the Context page exists | One line: open the Context page |
| Memory "Tidy" | no screen (`POST /app/context/tidy` exists) | A button and a review screen |
| A context file that is not plain text | Not read by the server | Readers for PDF and documents |
| "Why it's here" on a context line | no-op for items, feedback and integrations | Pages to open |

### Boards

| Control | Status | Needed |
| --- | --- | --- |
| "New board › From a scroll session" | A notice only | Build it |
| Permission picker under the board's prompt | Shown, never sent | Send it or remove it |
| The helper reading a picture of the board | Tabled (docs/10) | Later |

### History

| Control | Status | Needed |
| --- | --- | --- |
| Sessions the app measures | Sent as they are scrolled (14 Dec) | - |
| Click the focused session to reopen it | Opens a measured session as it was left (14 Dec, checked). One from an export has no scroll session, and the page says so | - |
| A linked or cited chat | Opens the chat (14 Dec) | - |
| "Write a digest" on a measured session | hidden | Show it, and turn on `MVP_DIGESTS_MEASURED` after its eval |
| Link a chat to a session; end a session | no screen (routes exist) | Controls on the session |
| Remove a session | no screen (route exists) | A control, with a confirm |
| Remove a date range | Built (Settings › Privacy and data), on under `scripts/dev.sh` since 15 Dec ([A-054](amendments.md)). Removing one item is not built | One item; a mark on old cards whose item is gone |
| How much of an older export stays | Decided: everything stays, and the person deletes by date ([A-054](amendments.md)) | - |
| Your own accounts | no screen (four routes exist; Instagram only) | A screen; other platforms on the server |
| Private items; friends' posts as links ([A-049](amendments.md)) | Not built | A setting, and the server side of A-049 |
| Filter | no screen | A filter on the list |

### Scroll session

| Control | Status | Needed |
| --- | --- | --- |
| "Ask a question about what's going on" | no-op | A chat tied to the session (docs/12 S-B5) |
| "View all" scroll sessions | no-op | History, filtered to them |
| Stop a search | Ends the browser's request only | Issue 7 |

### Tracker

| Control | Status | Needed |
| --- | --- | --- |
| Entertainment notice ([A-050](amendments.md)) | hidden; accepted, not built on the server | The rule that watches time in the app, and a notice |
| Chart options | Kept in this browser only | Save through `/app/settings` |

### Rules and tasks

| Control | Status | Needed |
| --- | --- | --- |
| Scheduled tasks | Made from "New task" (14 Dec) | Issue 8 |
| Delete a rule | No control. The server ends a rule only in a chat. | A control, and `DELETE /app/rules/{id}` allowed to end it |
| Open a run | Marks it seen only | Show the run's output |
| "Set up in a chat" | Opens an empty chat | Carry the intent into the chat |
| Access and Notifications in the editor | Sent, then dropped or refused by the server | Notifications on the server; access editing |
| "Always allow" for an action | Refused: "Each one asks." | Standing grants (A-045 stage 3) |
| A task that emails after a yes | Off (`MVP_TASK_ACTIONS`) | Its eval re-run, then the switch |
| Triggers: email, calendar, deadline, session end | Refused | The triggers on the server |
| Integration names on rule rows | From stand-in data in every mode | Action ids agreed with the server (docs/12 P-B6) |
| Hints that say "the Plugins page, which comes later" | Stale words | Reword |

### Plugins and imports

| Control | Status | Needed |
| --- | --- | --- |
| Connect, disconnect, uninstall, turn off, change a permission | Sent, always refused by the server | Sign-in to each service; per-action permissions; turning a source off |
| "Add": upload a plugin, custom connector, marketplace; "…": submissions, directory | no-op | Build, or remove until there is a plan |
| "Allow and run them" (the yes to Google on the import card) | Off (`VITE_IMPORTS_CONSENT` unset) | Turn it on; add a way to take the yes back |
| Sources other than Instagram and YouTube | In demo data only; no importer | An importer each |
| A large export | One request, no parts, no resume of an upload | Chunked upload |
| Gmail and Calendar | Shown in stand-in data. The server writes a link or a file, and signs in to nothing. | OAuth and real writes |

### Settings

| Control | Status | Needed |
| --- | --- | --- |
| Theme, autoplay, show costs, demo switch | Work, in this browser only | Nothing, or save to the server |
| Name; "What should answers call you?"; "What best describes your work?" | Stored, never used | Send to the server; onboarding asks them |
| Web lookup, privacy level | "Soon", though `PATCH /app/settings` exists | Wire the rows |
| Usage | Answers and searches: today's figure from `GET /app/usage` (14 Dec). Digests and board helpers: fixed text | Counts for those two |
| Export everything; delete everything | "Soon". The server has both as chat commands only. | Two routes, two confirms |
| Notifications (every switch) | "Soon" | Notices on the server first |
| Connect your agent (MCP) | "Soon". The server's MCP runs by hand for one person, with no network address. | A hosted MCP endpoint and a token screen. This is the paid core. |
| Photo, devices, log out everywhere, delete account | "Soon" or fixed | Sign-in |
| Upgrade, payment | "Soon" | Billing |
| Language | One choice | Later |
| Desktop, extension and phone apps | "Soon" | Later |

## 3. Onboarding and sign-in (missing whole)

| Piece | Today | Needed |
| --- | --- | --- |
| Who the person is | One person, named when the server starts. No request says who it is from. | Sign-in, a token on every request and stream, a person per request |
| Where it runs | This computer only | Hosting, HTTPS, and the allowed origins that go with it |
| Sign-up | A phone sign-up page for the text channel exists. It is not joined to the app. | A sign-up that makes a person and an empty library |
| Consent | Assumed by a switch (A-053). Before: a text typed in a chat. | A screen that shows the text and records the yes. The text must name Anthropic, OpenAI, project texts (A-041) and board notes (A-048). `/app/status` must say whether the person agreed. |
| The yes to Google | A route exists; its button is off | The button, and a way to take it back |
| First questions | Goal and email were asked in chat after consent. With A-053 they are not asked. | Screens for the goal, what to call them, their email with its 6-digit check, their time zone |
| Own accounts | Routes exist; no screen | Ask during onboarding, as it changes what an Instagram import keeps |
| First export | Plugins page only | A guided step: how to request each export, with the followers box ticked |
| Empty states | A new person sees empty pages | What to do first, on each page |

## 4. The server: what it refuses or lacks

| Area | State | Needed |
| --- | --- | --- |
| Notices | None, in the app or on a phone | A notice action and a place to read them |
| Rule and task triggers | Set times, random times, "when you save something" | Email, calendar, deadline, session end |
| Task actions | Email to the person only, behind a switch, each one asked | More actions, standing grants |
| Email | Needs mail settings and a checked address; no app route sets the address | Routes for the address and its check |
| Calendar | A link and a file | Sign-in and real events |
| To-do | The server's own list; outside services by an operator's token only | Per-person connections |
| MCP | Read-only, started by hand, one person | A hosted endpoint, tokens, a paywall |
| Delete and export my data | Chat commands | Routes |
| Importers | Instagram (JSON, with followers) and YouTube Takeout | Others; Instagram in HTML is refused |
| Accepted, not built | A-049 (friends' posts as links), A-050 (entertainment notice), A-045 stage 3 | As each says |
| Proposed | A-054 (how much of an older export stays) | Both founders' decision |

## 5. Decisions (answered 14 Dec 2026)

| # | Question | Answer | State |
| --- | --- | --- | --- |
| 1 | May the router file live in the repo? | Yes. But the yes was given before this was known: its training searches were written by a model shown items from a founder's own library. The file holds numbers only. To be confirmed. | The repo now has a place for it and the import looks there last (`experiments/demo/assets/`). The file itself is on no computer but a founder's. |
| 2 | Project instructions on in `scripts/dev.sh`? | Yes | Done 14 Dec |
| 3 | Pickers | On. Opus, Sonnet and Haiku. Opus at Medium at most. | Done 14 Dec, enforced on the server. Opus and Haiku answers are not measured. |
| 4 | A-054 | Keep everything by default. A person can delete by date, with a warning. | Accepted; not built |
| 5 | The co-founder's yes for A-052 and A-053 | Given | Recorded. Still owed for A-054. |

## 6. The order of work (the founder's, 14 Dec)

| Step | What | State |
| --- | --- | --- |
| 1 | The router (issue 1) | A place in the repo is ready; the file is to come from a founder |
| 2 | App wiring for routes that already exist: cancel, tasks, settings, usage, tidy, own accounts, session end, link and remove | Cancel, tasks and usage done 14 Dec; the rest open |
| 3 | History: reopen a session, open a linked chat, delete by date (A-054) | Reopen and linked chats done 14 Dec. Delete by date: built on both ends, switched off until the co-founder's yes |
| 4 | Boards: asking for a change on the board | Built 15 Dec ([A-055](amendments.md), [A-056](amendments.md)): rewrite, rename, move, recolour, remove, and a follow-up on a proposal. Needs a live run of `eval_boards --set change`, before and after. |
| 5 | Plugins, and templates for making new ones | After boards |
| 6 | Tracking sessions as a person scrolls in the app (issue 11), towards a desktop app | After plugins |
| Later | Onboarding and sign-in; a router and addresses in the app; notices, triggers and task actions; real connections; hosted MCP and billing | Not ordered yet |

## Test results (11 Dec 2026)

| Check | Result | Notes |
| --- | --- | --- |
| Backend tests before this day's changes, all 209 files | 7,699 passed, 2 failed, 2 skipped | In three groups |
| Failure 1: a context test fixed to November dates | Fixed | The code read the real day. It now takes the test's clock. Not a fault a person would meet. |
| Failure 2: the MCP daily-cap test, only after the board-routes file | Fixed | An eval module left a setting behind for later tests. Known since 4 Dec. |
| Backend tests after this day's changes, all 211 files | 7,711 passed, 0 failed, 2 skipped | Two groups ran one small commit before the last; that commit changes start-up only when the consent switch is on |
| One test that fails now and then | Open | `test_brain_r28_repair.py`, "a quote held by one cited row". It failed twice while other suites ran beside it, and passed 30 of 30 times alone, on old and new code. It tests the check on a number's source, so it is worth finding. |
| `scripts/check-combined.sh`, with no keys | 147 of 147 passed | Chat 21, scroll 11, workspace 12, plugins 21, history 14, tracker 19, rules 24, boards 25 |
| Demo accounts through the real importer, no router on the computer | 1 of 3 imported | Markets: done, YouTube only. Art and streamer hold both platforms and failed (issue 1). |
| The art demo again, with a blank stand-in router in another listed library | Imported, 22 items | Shows the import works once any listed library has the file. The stand-in was not kept. |

The combined check passes on fixtures with fake models. It does not measure a session, press Stop against a live model, or import an export, which is why issues 1, 7 and 11 were not caught by it.

### After the 14 Dec work (mvp102 and mvp103)

| Check | Result |
| --- | --- |
| Backend tests (`experiments/mvp/tests`, keys unset) | 7,725 passed, 0 failed, 2 skipped |
| Browser check (`scripts/check-combined.sh`) | 174 of 174, in 11 checks |
| Not checked | A live model; Opus and Haiku answers; a real export; delete by date on a real library |

The board finding is in [A-055](amendments.md): the change helper only adds, so "change this" is refused by design. That is the likely cause; the failing request was not reproduced.

