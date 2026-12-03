# Glossary

| Term | Meaning |
| --- | --- |
| **Intake** | Getting data in from platforms and providers, exactly as received, into `raw_records`. Not to be confused with *search*, which finds things for the user. |
| **Raw record** | One payload exactly as received (an export entry, a webhook body, a DM share object, an API response). Append-only. |
| **Processor 1 / adapters** | Platform-specific code that turns raw records into Items and Interactions. |
| **Processor 2 / core** | Everything after the adapters: clean, understand, filter, index, organize, personalize, and the query API. Platform-agnostic. |
| **Item** | One piece of content (a reel, post, video), stored once per user. |
| **Interaction** | Something the user did with an item: share, save, collection, like, comment, watch, view. |
| **Self-share** | Sending content to yourself (another of your own accounts, or our product account). Save-strength signal (1.0). |
| **Friend share** | Sending content to someone else. Interest plus a social reason (0.6). |
| **Own account** | An account that belongs to the user, used to detect self-shares. Suggested by the processor, confirmed by the user. |
| **Enrichment / tier** | Extra understanding of an item. Tier 0 metadata, 1 embedding and filter, 2 transcript, 3 visual/on-screen text and entity extraction. Higher tiers only when worth it. |
| **Information gate** | Check that a caption has enough real text to place (`ok`), else `low` (too thin) or `non_english`. |
| **Filter** | Classifier: content vs entertainment vs social (friends). |
| **Item card** | The processor's structured view of an item: filter result, type, facets, summary, theme, goals. |
| **Facet** | Structured fields for a type: recipe ingredients, place name and city, opportunity deadline… |
| **Theme / sub-theme** | Stable groups of related content (two levels). IDs never change once created. |
| **Theme space** | The frozen transform (mean, PCA) used to place new items into existing themes. |
| **Candidate theme** | A cluster of leftover items not fitting existing themes, waiting for the user to confirm. |
| **Relation** | What a theme means to the user: pursue, practise, someday, enjoy, mute. |
| **Pinned** | A theme the user named, labelled, or a rule depends on; never changed automatically. |
| **Trend** | rising, steady, fading, dormant: recent 6 months vs 6–18 months ago. |
| **Direction** | The user's goals and theme relations, compared with where attention actually goes. |
| **Theme check** | The onboarding/verification screen where users label themes. |
| **Verification question** | A one-tap question chosen for how much it teaches us. |
| **First report** | The output right after upload: summary, useful-share reality check, highlights, themes, opportunities, questions. |
| **Query API** | The processor's JSON-in / JSON-out interface. Read-only. |
| **Interpreter** | LLM step that turns a natural-language request into a validated RuleSpec. |
| **Rule / RuleSpec** | when (trigger) + content (query) + do (actions). |
| **Action registry** | The list of output actions that exist, with parameters and side effects. Nothing else can run. |
| **Executor** | Runs rules: queries the processor, dedupes, renders, calls actions, records deliveries and placements. |
| **Delivery** | A record of what a rule sent, used to avoid repeats. |
| **Placement** | Something we created in a user's tool (email, calendar event), tracked for sync and undo. |
| **Digest** | Periodic summary: what rules did, suggested actions, suggested rules. |
| **Hub** | The future web app. Not being built yet. |
| **Board / vision board** | A Pinterest-style collection of media from any platform, curated by hand with related-item suggestions. Later (frontend). |
| **Similar / related items** | Items closest in meaning (embedding space) to a set of items, across all platforms and interaction kinds. |
| **MVP 2 / the app** | The second MVP (`11-app-mvp.md`). Terms below marked *MVP 2* belong to it. |
| **Embed** | *MVP 2.* A platform shown inside the app in a webview, where the user is logged in on their own device. |
| **Self-scroll** | *MVP 2.* A finite feed for a query, built from the user's own history, optionally with outside results. |
| **Tracker** | *MVP 2.* The page of the person's consumption history as counts they can filter and explore ("Your consumption history"), served by the `history_*` query ops over the history rollup (A-012). |
| **Entertainment notice** | *MVP 2.* An opt-in in-app notice when measured entertainment time passes a limit the person set; a preset rule (A-012). |
| **Session / session digest** | *MVP 2.* One stretch of consumption, estimated from exports or measured in the app, and its summary. |
| **Personal context** | *MVP 2.* The Markdown document of what the user is doing and working toward, read by every chat. It has fixed sections and a free User input section. It is stored as lines, written by the AI or by the user and kept apart, and is never rebuilt (A-009). |
| **Context line** | *MVP 2.* One statement in the personal context, with its section, provenance, evidence and, optionally, a project and a link to a goal or theme. |
| **Project memory** | *MVP 2.* The personal context's lines tagged with one project, shown in that project's Memory tab. |
| **Never-mention document** | *MVP 2.* User-written list of things that must not appear in what the AI writes into the personal context. User data. |
| **Project** | *MVP 2.* A user-made group of chats, boards and self-scrolls; a signal of direction. |
| **Agent task** | *MVP 2.* A prompt run on a schedule or event with tools, limited to registered actions. Distinct from a Rule. |
| **Auto mode** | *MVP 2.* Opt-in: a verifier agent approves an agent task's undoable actions in place of the user. |
| **MCP** | Model Context Protocol: how the user's own AI agent connects to their data. Paid core; built after the query API. |
