# 10 · Decisions

Newest first. Don't reopen a decision without new evidence. To change one, propose it in [amendments.md](amendments.md); once accepted, add a new row here that supersedes the old one and links the amendment (e.g. "see A-003").

| Date (2026) | Decision | Why | Status |
| --- | --- | --- | --- |
| 3 Dec | MVP 2: the person can turn on a list of friends' posts in their own History, off by default: links and creators' handles only, never captions, never in a digest, search, the tracker, an agent, a log or an eval. Accounts that are the person's own are confirmed first (at the start, and on a page per platform where accounts can be added or crossed off), so what they send themselves counts as theirs. Amends AGENTS.md rule 8 and `07-privacy-and-safety.md` › Friends. See A-014 | The History page is the person's own record; a count hides what they watched, and much of it was misfiled sends to their own accounts | Agreed |
| 3 Dec | MVP 2: a tracker page of the person's own history as counts they can filter and explore (headline, heatmap, bar charts of topics, channels, weekdays and hours, sources, advanced stats, records), served by three read-only ops over a derived hourly rollup. New uploads recompute only their days and are deduplicated, so a new source joins without double counting. An opt-in entertainment notice on measured time only, as a preset rule (`session.ended`, `only_if`, `notify.in_app`). See A-012 | Cheap (counting, no model calls), honest about estimates, and the first proof an upload was worth it | Agreed |
| 2 Dec | MVP 2: the personal context is stored line by line under fixed sections, plus a free User input section, and rendered as Markdown. The AI's lines and the person's lines are kept apart. Chats change single lines through validated changes. It is never rebuilt: undo, a change history and backups the person controls cover loss, and whole-database backups are kept 7 days. The never-mention check has code flag lines and a small model decide. A project's memory is the lines tagged with it. Updates the 30 Nov personal-context row (A-009) | Edits from many chats can't overwrite each other; agents always find the same structure; the person's lines are never touched by the AI | Agreed |
| 30 Nov | A second MVP, the app, is agreed (`11-app-mvp.md`): chat citing the user's own history, embedded platforms, self-scroll, session digests, consumption history, agent tasks, boards. It is separate from the current MVP, which continues unchanged; decisions below stay in force for MVP 1. See A-001 to A-007 | The current MVP is fine but smaller than the vision; keeping them separate protects the work already planned | Agreed |
| 30 Nov | MVP 2: platforms are embedded in the app with sessions kept on the device, viewing recorded on the device, the agent never driving the webview, and no account of ours browsing a platform. For MVP 2 only, this replaces the Sep "official API only" capture decision (A-002) | Continuous, measured capture without the user leaving the app | Agreed |
| 30 Nov | MVP 2: agent tasks (scheduled LLM agents) exist beside RuleSpec rules, limited to registered actions and confirmed destinations, with an opt-in auto mode for undoable actions (A-004) | RuleSpecs cannot express open-ended helpers | Agreed |
| 30 Nov | MVP 2: no theme check screen; themes and relations are inferred from chat and self-scroll feedback, shown in an editable personal context, with a user-written never-mention document (A-005) | Learning from use is lower friction than a form | Agreed |
| 30 Nov | MVP 2: time and sessions may be estimated from exports if labelled as estimates in the data and the UI; outside-history recommendations are in scope (A-003, A-006) | Labelled estimates keep the honesty rule's intent | Agreed |
| 28 Oct | Vision boards (Pinterest of all media) and semantic search come later in the frontend; the backend embeds every item and exposes `similar` / `suggest_for_board` so boards need no backend redesign | Boards are a core part of the vision; groundwork is cheap now and expensive later | Agreed |
| 28 Oct | Backend first; frontend deferred | Prove the processor and the data flow before designing screens | Agreed |
| 28 Oct | Python for the whole backend (FastAPI + workers); Supabase for database, vectors, auth, storage and queues | Processor is ML work; intake needs media/parsing tools; one language for both founders | Agreed |
| 28 Oct | Supabase Edge Functions are not used for intake | Time/memory limits; intake jobs are long and heavy | Agreed |
| 28 Oct | Split: Derrick owns both processors (adapters + core) and the interpreter; Eason owns intake, then triggers/executor/output actions | Each owns something that works end to end; they meet at `raw_records`, the query API and the action registry | Agreed |
| 28 Oct | MVP: 2 inputs (Instagram, YouTube), 2 outputs (email, then Google Calendar), basic processor | Smallest scope that exercises every layer | Agreed |
| 28 Oct | Local database / desktop app (Electron) is a future direction, not MVP; all storage behind `db/` so it can move | Scheduled rules, shared cache and phone capture need a server now | Agreed |
| 28 Oct | Processor is read-only (query API, JSON in/out); side effects only in the executor | A query bug can never send email; processor testable alone | Proposed |
| 28 Oct | Every request compiles to a RuleSpec: when + content + do, using only registered actions; preview before activation | The LLM fills a form; code acts; safe and testable | Proposed |
| 28 Oct | Onboarding asks only platforms, a guess at how much is useful, and an optional goal; the rest comes from the theme check | Low friction; "your guess vs your data" is a strong first-report moment | Proposed |
| 20 Oct | Add a fourth theme relation, *someday*: wanted but parked, never nagged, resurfaced when time frees up | 4 of 12 answers in the first test were "want it, no time" | Agreed |
| 20 Oct | Merge overlapping candidate themes and fold them into existing themes before asking | Overlapping pairs got identical answers | Agreed |
| 19 Oct | Themes update by incremental assignment with a frozen transform; leftovers become candidate themes the user confirms | Re-clustering kept 9 of 23 themes after a 9% data change; incremental kept all | Agreed |
| 19 Oct | Own accounts are suggested by the processor and confirmed by the user | Reply-based and share-ratio rules both misfired on real data | Agreed |
| 18 Oct | DM shares are interactions: to self = save strength (1.0), to a friend = 0.6, received = only if acted on | Shares outnumber saves ~5:1; self-shares barely overlap with saves | Agreed |
| 18 Oct | One processing path for all platforms; only adapters differ | No per-platform processors | Agreed |
| 18 Oct | Embeddings are the backbone for search, themes and direction | Keyword search alone misses meaning | Agreed |
| 18 Oct | Search runs over all items; themes filter or boost, never gate | A misfiled item would be unfindable | Agreed |
| 18 Oct | Tiered, on-demand enrichment with a shared cache for public content | Enriching everything is too expensive | Agreed |
| 18 Oct | Collections are saved searches evaluated lazily; a rule is a collection with a trigger and an action | One cheap mechanism | Agreed |
| 18 Oct | Interaction intent defaults to interest; only friend/support biases get rules | Per-interaction intent models cost more than they add | Agreed |
| 18 Oct | Theme IDs and embedding versions stable across runs; pinned themes never auto-changed | Names, rules and agents depend on them | Agreed |
| 18 Oct | Questions are chosen by the LLM layer by information value | Template questions were shallow | Agreed |
| 18 Oct | Personalization via lightweight per-user layers, not per-user model training | Cheap, fast, reversible | Agreed |
| 18 Oct | Match goals against items, not theme averages | Theme-level matching gave wrong results | Agreed |
| 17 Oct | History export backfills once; ongoing data arrives through shares | Shares are the user's own filter | Agreed |
| 17 Oct | Center embeddings and reduce to 20 dims (PCA) before Ward clustering | Raw vectors were too similar to cluster | Agreed |
| 17 Oct | Information gate holds back captions with too little text | Thin captions were pulled into random themes | Agreed |
| 15 Oct | Raw / core / derived storage layers; versioned JSON; new processor versions beside old ones | Change processing without migrations; safe rollouts | Agreed |
| 15 Oct | One global Item/Interaction model; platform extras in typed `platform_data` | No per-platform columns | Agreed |
| 15 Oct | pgvector inside Postgres; hybrid search | No separate vector database | Agreed |
| 15 Oct | Transcripts not stored; summaries and moments kept | Platform terms and privacy | Agreed |
| Sep | Official Instagram API only for capture; no logged-in automation | Avoids bans and platform risk | Agreed |
| Sep | Real deletion; no ads; no selling data | Trust is the positioning | Agreed |
| Sep | MCP access for the user's own agent is a first-class output and the paid core | Defends against commoditisation of the AI layer | Agreed |
