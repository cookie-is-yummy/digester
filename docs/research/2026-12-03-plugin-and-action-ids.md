# One list of plugin and action ids

3 Dec 2026. **Accepted by the requesting founder the same day, with the seven answers at the foot** (A-047). Where an answer differs from a row above it, the answer wins. Paper only: no code changes with this page. It is the first step of B9 in [the backend plan](2026-12-03-frontend-review-and-backend-plan.md), and the subject of A-047.

The founder asked for it on 3 Dec: "yes, we should create an agreed to list of plugin and action ids."

## Why a list is needed

Five places name actions or plugins today, and they do not agree.

| Place | What it holds | Status |
| --- | --- | --- |
| `docs/06-rules-and-actions.md`, "MVP actions" | Four ids: `email.send`, `calendar.create_event`, `instagram.reply`, `document.append` | Proposed |
| `experiments/mvp/actions/__init__.py`, `REGISTRY` | 18 actions that run today | Prototype |
| The app's stand-in data, `app/src/mock/pluginDetails.ts` and `app/src/mock/integrations.ts` at `c3dd747` | 26 action ids: 24 across 7 integrations, and 2 more on the rule page | Stand-in |
| A rule as the server sends it (`/app/rules`) | `allowed` and `connectors`, both always empty. The app's rule page names integrations from its stand-in, whatever store it uses (`app/src/main.tsx`). | No id crosses yet |
| The chat's status lines, `app/src/components/chat/integrations.ts` | Two integration ids with a hyphen: `gmail`, `google-calendar` | The plugin page writes `google_calendar` |

Only `email.send` is the same in the first three.

## The rules proposed for an id

| Rule | Why |
| --- | --- |
| A plugin id is lower case with underscores: `google_calendar`. | The app's ids already look like this. |
| An action id is `<namespace>.<verb>`, with a noun added where the verb alone is unclear: `calendar.create_event`, `youtube.unsubscribe`. | The app's and `docs/06`'s ids already look like this. |
| One spelling of a plugin id everywhere, with an underscore. The chat's `google-calendar` becomes `google_calendar`. | Two spellings of one service will not match. |
| Each action belongs to one plugin, or to the app itself. | The permissions page lists actions by plugin. |
| One id for one thing the person sees, however many routes do it. | Todoist by token and Todoist by sign-in are one "Add a task". |
| An agreed id never changes. A new meaning gets a new id. | Rules and permissions are kept by id. |
| The server maps an agreed id to its own action name. The prototype's names stay. | No rename in `experiments/`; the map lives where the app is served. |
| An action the person cannot use is not listed. | Operator-only helpers would show a switch that does nothing. |

## Plugins

| Plugin id | Kind | In the app's stand-in | On the server today | Proposed |
| --- | --- | --- | --- | --- |
| `youtube` | social | Yes | Importer; four actions on the person's account | Keep. See question 1 for its actions. |
| `instagram` | social | Yes | Importer | Keep. |
| `tiktok`, `x`, `pinterest`, `reddit`, `bluesky` | social | Yes | Nothing | Not served until an importer exists. |
| `email` | integration, included | Yes | `email.send` | Keep. |
| `google_calendar` | integration, included | Yes | Nothing through Google. A link and a file only. | Keep the id. Served after step 7 (sign-in). |
| `calendar_link` | integration, included | No | `calendar.add` | New. Any calendar, no sign-in. |
| `todo` | integration, included | No | `todo.add` | New. The person's own list, kept by us. |
| `todoist` | integration | Yes | Two routes, operator only | Keep. Served for everyone after step 7. |
| `ticktick` | integration | No | One route, operator only | New. Served after step 7. |
| `gmail` | integration | Yes | The operator's own mailbox, any provider | Keep the id for Gmail. See question 3. |
| `google_drive`, `notion`, `obsidian` | integration | Yes | Nothing | Not served until built. Ids kept for later. |
| `boards`, `context`, `documents` | Named on the app's rule page only | Yes | Boards: B7. Context: the context document (A-029). Documents: nothing. | See question 4. |

The reply in the chat (`message.send`) is not a plugin. It is the answer itself and cannot be turned off.

## Actions the server runs today

"Asks" is the server's rule now. "Rule" says whether a rule may run it: in its own steps, or under the person's standing yes.

| Server name | What it does | Who | Asks | Undo | Rule | Proposed id | Plugin | App's stand-in id |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `message.send` | The reply in the thread | Anyone | No | None | Yes | `message.send`, not listed | None | None |
| `email.send` | The answer to the person's own verified address | Anyone | No | None | Yes | `email.send` | `email` | `email.send` |
| `email.draft_link` | A link that opens one draft, to someone else, in the person's own mail app | Anyone | No; the person sends it | None | No | `email.open_draft` | `email` | None |
| `calendar.add` | An "add to calendar" link and an `.ics` file | Anyone | No | None | Yes | `calendar_link.offer_event` | `calendar_link` | None |
| `todo.add` | Each pick on the person's own list | Anyone | No | None | Yes | `todo.add_item` | `todo` | None |
| `todoist.add` | Tasks in Todoist, by a token | Operator | Yes | Delete | Yes | `todoist.create_task` | `todoist` | `todoist.create_task` |
| `todoist.mcp_add` | The same, by the person's sign-in | Operator | Yes | Delete | Yes | `todoist.create_task` | `todoist` | `todoist.create_task` |
| `ticktick.add` | Tasks in TickTick, by a token | Operator | Yes | Delete | Yes | `ticktick.create_task` | `ticktick` | None |
| `mailbox.draft` | One draft in the operator's Drafts folder | Operator | No; it sends nothing | Delete | No | Not listed. `gmail.create_draft` is kept for a Google route. | None | `gmail.create_draft` |
| `mailbox.send` | Sends one draft from the operator's address, after a hold | Operator | Yes | Hold | No | Not listed. See question 7. | None | None |
| `youtube.playlist_make` | One private playlist | Anyone | Yes | Delete | No | `youtube.create_playlist` | `youtube` | None |
| `youtube.playlist_add` | Videos onto a playlist | Anyone | Yes | Delete | Yes | `youtube.add_to_playlist` | `youtube` | None |
| `youtube.unsubscribe` | Unsubscribes from the channels shown | Anyone | Yes | Subscribe again | No | `youtube.unsubscribe` | `youtube` | None |
| `youtube.subscribe` | Subscribes again; undo only | Anyone | Yes | Unsubscribe | No | Not listed: it is the undo | `youtube` | None |
| `mac.reminder`, `mac.event` | Reminders and events on the operator's Mac | Operator | Yes | Delete | Yes | Not listed | None | None |
| `webhook.post` | One JSON to the operator's own address | Operator | Yes | None | No | Not listed | None | None |
| `browser.cancel` | The last press of a cancel page (A-016, Proposed) | Operator, or all by a switch | Yes | None | No | Not listed until A-016 is decided | None | None |

One thing must not be blurred. The server's `calendar.add` is not the app's `calendar.create_event`. It offers a link and a file, and writes to no calendar. That is why it gets its own id.

## Ids the app's stand-in has and the server does not

| Plugin | Ids | What they would need |
| --- | --- | --- |
| `google_calendar` | `calendar.read_events`, `calendar.find_free_time`, `calendar.create_event`, `calendar.update_event`, `calendar.delete_event` | Google sign-in (step 7); a read connector; an action that writes |
| `gmail` | `gmail.search_threads`, `gmail.read_thread`, `gmail.delete_draft` | Google sign-in; reading mail is new, and `docs/07-privacy-and-safety.md` must say what is kept |
| `google_drive` | `drive.read_document`, `drive.create_document`, `drive.share`, and `document.append` (see question 4) | Google sign-in; all new |
| `notion` | `notion.search`, `notion.append_page`, `notion.add_row`, `notion.archive_page` | All new |
| `todoist` | `todoist.list_tasks`, `todoist.complete_task`, `todoist.delete_task` | Delete exists as undo only; list and complete are new |
| `obsidian` | `obsidian.search`, `obsidian.write_note` | A local folder: not reachable from a server |
| Rule page only | `board.add`, `context.add`, `document.append` | See question 4 |

`docs/06`'s `instagram.reply` is in neither list. It needs Instagram messaging, which is not built.

## Permissions: the app's three words against the server's rules

| The app | The server today | Proposed meaning |
| --- | --- | --- |
| `allow` | No yes is asked (`confirm` is `never`), or a rule holds a grant (`rule_grant`) | Runs without a card. Only where the action can be undone or reaches only the person. |
| `ask` | A yes to the exact rows shown (`confirm` is `send_word`) | A card each time. |
| `blocked` | No such state for one action; a connector can be off | The action is never offered. |
| `alwaysAsks` | No field. Nearest: `undo` is `none`, or it reaches another person | Set by the server for deletes, sends to others, and anything with no undo. |

Setting `allow` on an action that asks today changes rule 6. That is A-045, stage 3, and waits on the founders.

## The founder's answers (3 Dec 2026)

| # | Question | Answer | What changes on this page |
| --- | --- | --- | --- |
| 1 | The app says a social plugin has no actions. YouTube has four. Where do they sit? | On the same plugin. A social plugin has two parts: content retrieval, which has no actions, and action, which has them. | `youtube` lists its four actions under its action part. The app's type gains that part (A-037). |
| 2 | Are operator-only helpers (`mac.*`, `webhook.post`) ever listed? | Never. | None. |
| 3 | Is the mailbox `gmail`, or a provider-neutral `mailbox`? | A provider-neutral `mailbox`, once IMAP and SMTP are ready. | The listed plugin is `mailbox`, not `gmail`. Its actions are `mailbox.draft` and `mailbox.send`. The `gmail.*` ids in the tables above are not used. |
| 4 | Are `boards`, `context` and `documents` plugins? | No. They are parts of the app. | `board.add`, `context.add` and `document.append` keep their ids and need no install. |
| 5 | Keep `email.open_draft`, which goes to someone else? | Yes: the person sends it themselves. | The app's line becomes "We never send to anyone else". |
| 6 | The naming rule, and the one spelling `google_calendar`? | Agreed. | None. |
| 7 | May a listed plugin send mail to someone else from the person's own mailbox? | Yes, when the permission is properly granted. | `mailbox.send` may be listed. It asks each time unless the person themselves set it to always allow. A checker never grants it (A-045). |

"Once we are ready for IMAP and SMTP" means the mailbox is not listed yet: it needs the person's own mailbox sign-in, which is step 7.

## What follows a yes

| Step | Needs |
| --- | --- |
| `docs/06-rules-and-actions.md` gets the agreed table in place of "MVP actions (Proposed)". | The co-founder's yes, since that doc is shared |
| The server lists `email`, `calendar_link` and `todo` with their real actions and real permissions. | The same; no sign-in needed |
| `youtube` lists its actions for a person who has connected it. | Answer 1; acting on the account needs the write sign-in (app-branch P-B9) |
| The rule page reads its integrations from the server, not the stand-in. Today it reads the stand-in with every store. | An A-037 row |
| The chat's status lines use the agreed plugin ids. | An A-037 row |
| Everything that signs in to an outside service. | Step 7, last |
