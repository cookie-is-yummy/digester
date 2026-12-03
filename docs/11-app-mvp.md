# 11 · MVP 2: the app

**Status: Agreed direction (30 Nov 2026). Frontend components started in `app/`; nothing else built.** This is a second MVP, separate from the one in `00-vision.md`. MVP 1 (export → processor → first report → rules → email and calendar) continues unchanged and is the engine MVP 2 runs on. Where this doc differs from docs 00 to 09, the difference is recorded in `amendments.md` (A-001 to A-007) and applies to MVP 2 only.

Design mocks for the eight screens exist outside the repo (Derrick).

## Why

- **Agents become how people act.** People with access to agents increasingly direct work instead of doing it.
- **So people consume more than they produce.** Even "making" something with AI is mostly reviewing what it made. AI also lowers the cost of producing media, so there is more of it competing for attention.
- **Understanding and directed action become the barrier.** What separates one consumer from another is how well they understand what they consume and whether they act on it. Useful content today ends up "saved for later" and forgotten.
- **Existing tools only limit screen time** (Brick, app limits, Screen Time). We do not block. We make consumption something the user directs and builds on.

Start with younger, working-age users; the product is meant for everyone who scrolls.

## What it is

A desktop app first, phone later. It looks like a familiar AI chat so people can start at once. The difference is what it knows: the user's own media history and current context.

| Screen | What it does |
| --- | --- |
| **Home / chat** | A chat box, projects in the sidebar, recent sessions. Answers cite the user's own reels, videos and articles, and use the personal context. Cited items open in the embed panel. |
| **Embed panel** | The platforms inside the app. The user logs in themselves and scrolls without leaving. They can ask the AI about what they are watching. |
| **Plugins** | Calendar first, email later. Read for context that matters now (a trip next week, a cancelled dinner). Any change is proposed and confirmed. |
| **Self-scroll** | A finite feed for a query ("things that might inspire my next project"), built from the user's own history, with like/dislike per item. A toggle adds results from outside their history. Filterable by project; a board can open its own. |
| **Session digest** | Each scroll session logged: what was watched, for how long, what it relates to, what was added to the context. |
| **Consumption history** | Activity over time, topics, share by platform and by kind of source. |
| **Rules and scheduled tasks** | Processor rules plus agent tasks (see below), each showing its schedule and where its output goes. Templates and default helpers. |
| **Boards** | A canvas inside a project. Items dragged in from any platform, shown with title and thumbnail, plus quotes, notes and sketches. |

## Decisions

Each line is the accepted form, including the conditions it was accepted with.

**The app (A-001)**
- Desktop first, then phone. The pipeline from MVP 1 stays underneath.
- Free users get a cheap model. Paid tiers get better models within a credit quota. MCP for the user's own agent remains the paid core.
- The agent always asks before a side effect, except under auto mode (below).
- Some data stays on the device; data needed for scheduled work and MCP is on the server. The app always says which. Passwords and platform sessions are always local.

**The embed (A-002)**
- The user logs in themselves. Session cookies never leave the device. Official OAuth tokens (Google, YouTube) may be stored on the server as in MVP 1.
- Only reel and post feeds. DMs are not shown and never read.
- The agent never drives the webview without the user's hands on it. Guided export setup happens with the user logged in and watching.
- What the user views is recorded on the device as a capture source. First method to try: observing navigation and request URLs, with no code injected into the page.
- No account of ours browses a platform. Embedding gives us no permission from the platform; this route carries platform-terms risk and is accepted knowingly.

**Self-scroll (A-003)**
- Own history first. Outside results come from the YouTube search API; Instagram via web search, a paid provider only if needed.
- The feed is finite. Success is the share of shown items the user likes. Time in the app is a side signal, never a target.
- Outside results are also meant to widen the user's sources.

**Agent tasks (A-004)**
- Two kinds of rule. *Processor rules* are RuleSpecs as in `06-rules-and-actions.md`. *Agent tasks* are prompts run on a schedule or event with tools.
- An agent task may call only registered actions. Its destinations are fixed and confirmed when it is created. Each has a credit cap. Free plan: one task; paid plans more, bounded by credits.
- The chat proposes tasks when useful. Default helpers: context manager, theme and focus updater.
- **Auto mode** (opt-in): a separate verifier agent approves actions in place of the user. It sees the proposed action and the task's scope, not raw third-party text. It covers only actions we can undo. Deleting, and sending to other people, still ask the user. Every auto-approved action is logged and reversible.

**Personal context, projects, themes (A-005)**
- The **personal context** is a Markdown document about what the user is doing and working toward, which every chat reads and may add to. The user reads and edits it from the sidebar, in a Markdown editor. It has fixed sections (About me, Working toward, Right now, Interests, Preferences) and a free **User input** section that only the user writes. It is stored line by line, the AI's lines apart from the user's, and is never rebuilt; undo, a change history and context backups (both set by the user) cover loss (A-009).
- A **project's memory** is the personal context's lines tagged with that project, shown in the project's Memory tab. Its chats read them; with the project's account-memory switch off, they read and write only those (A-009).
- The **never-mention document** is written by the user. Nothing it covers may appear in what the AI writes into the context: code flags lines that may be covered, and a small model makes the final call. A line the user deletes may return unless this document covers it. It is user data and never regenerated.
- **Projects** and sub-projects are created by the user to group chats, boards and self-scrolls. They are a signal of direction.
- No theme check screen. Themes and relations are still stored, inferred from chat and from self-scroll feedback, marked as inferred, visible and correctable in the context.

**Sessions and history (A-006)**
- Before the app measures anything, sessions are estimated from export timestamps, shown as approximate ("~1h") with the basis on hover, and flagged as estimated in the data.
- Once the user scrolls in the app, sessions are measured.
- Charts state their basis ("from your exports") until measured data exists.
- The **tracker** (A-012) is the consumption history as a page to explore: every part filters the rest, advanced stats show how it changed over time, and sources being read show as "adding…" until they join.
- Reading history sources, each to be verified: publisher privacy exports, saved-article lists, read-later app integrations, a browser-history import filtered on the device to a list of media sites.

**Boards (A-007)**
- Items show title and thumbnail; a logo or known metadata when there is none. Thumbnails are cached on the device or loaded from the platform, not copied to our server.
- Excerpts are stored only when the user selected them.

## Ownership

Looser than MVP 1. Derrick owns the app and the more technical work. Eason owns more of the frontend and works on the app's frontend.

## Open questions

- [ ] Does URL observation in a desktop webview identify each reel as the user scrolls a feed? (Prototype.)
- [ ] A compliant way for agents to search sites that have no search API.
- [ ] Which data is device-only and which is on the server, table by table.
- [ ] Desktop shell (Electron or Tauri), and how the Python backend and the app share the contract. UI components are being built in `app/` with React + TypeScript + Vite and `motion` (Proposed, 30 Nov); they run in either shell.
- [ ] Which publishers offer a reading-history export.
- [ ] Ranking and safety pass for results from outside the user's history.
- [ ] Contract changes: context documents (A-009) and the history tables (A-012) are written into `03-data-contract.md`; still to come: sessions, feed feedback, agent tasks, projects, board item fields, the embed capture source.
- [ ] What MVP 2's first slice is, and its gate.
