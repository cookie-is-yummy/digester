"""PROTOTYPE ONLY - mvp61 (A-028, Proposed): the web channel, also answering the app's draft endpoints.

The app (`app/` on the branch `claude/adoring-mendel-0juis3`) reads each of its stores from a URL of its own
(`app/src/backend.ts`). This serves four of them from the chat core, in the shapes that branch's `app/README.md`
gives under "Chat backend" and "Self-feed results":

    POST /app/chat                  a ChatRequest; the answer as server-sent ResponseEvents       VITE_CHAT_URL
    POST /app/feedback              a FeedbackRequest: a rating of an answer (good, bad, taken back) VITE_FEEDBACK_URL
    POST /app/feed-search           a self-feed search; {"total", "items"}                        VITE_FEED_SEARCH_URL
    POST /app/suggestion-feedback   a rating of one self-feed card                    VITE_SUGGESTION_FEEDBACK_URL
    GET  /app/status                which person this server answers for, and what it serves
    GET  /app/workspace             projects, chats and context items (mvp62; A-029)       VITE_WORKSPACE_URL
    POST /app/workspace/changes     one change of the app's; the snapshot after it
    PUT|GET|DELETE /app/workspace/context/<id>/file          a context file, whole
    GET|DELETE /app/workspace/chats/<id>/turns, PUT .../turns/<turn id>     a chat's turns as the app drew them

    MVP_APP_API=1 MVP_APP_HANDLE=<a handle of people.json> python -m mvp.bot --channel web

It is an adapter at the channel's edge: the same handler, chat core and checks answer, and no prompt changes.
What it keeps:

- Off unless MVP_APP_API=1. One person, named by MVP_APP_HANDLE (the app has no sign-in yet); with none, every
  route answers 503. On this computer's own address only, like the test page.
- The app sends no token, so every request must come from a page of MVP_APP_ORIGINS (the app's dev addresses by
  default) and carry a JSON body. A page of another site is refused before anything is read.
- Nothing the model wrote is sent before code's check: status lines while the turn runs, then the checked answer
  from the footer's own blocks and sources. The unchecked draft is never sent (the app's text cannot be taken back).
- What the app sends besides the prompt is not trusted and not used: its `history` (this server keeps its own),
  the rating's `prompt` and `response`, a card's `url` and `query`, the `permission`. mvp67: the `model` and
  `effort` are read through a fixed table (brainwire.pick_of) and noted on the turn's record; the turn follows them
  only with MVP_APP_PICKERS=1.
- Each chat of the app has its own conversation state (brainwire.chat_scope), so a private topic opened in one
  chat does not carry into the next. A self-feed search has a state of its own, cleared before each search.
  The context document and the thumbs record are the person's, not a chat's: every chat reads them.
- One request of the app at a time for the person: a second waits. A message typed on the test page meanwhile is
  not taken (it would be joined to the app's).
- A self-feed search goes to the chat core directly, never through the handler: no word of a search box is read
  as a command. A chat message is a message like any other (the setup, consent and commands answer it too).
- No text of a message or an answer is logged.
"""
import json
import os
import re
import secrets
import threading
import time
from datetime import datetime, timezone
from urllib.parse import urlparse

from .web import WebChannel

ORIGINS_DEFAULT = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173"
MAX_BODY = 200_000            # a ChatRequest carries the chat's earlier turns (not used here, but sent)
PROMPT_MAX = 2000
# mvp73 (A-039): a chat's own limits. The app sends the chat's earlier turns with each message (never read here),
# so the body of a chat request is allowed to be large; a message over its limit is refused in words, never cut.
CHAT_BODY = 1_000_000          # mvp85 (app-branch C-B4): the app no longer sends the chat's history
CHAT_PROMPT_MAX = 8000
NO_MORE = "No more good matches were found."
FEED_SEEN_MOST = 5000         # links of searches with no session, remembered to leave them out of "more"
TURN_WAIT_S = 240.0           # the longest one request waits for its turn's answer
QUEUE_WAIT_S = 120.0          # the longest it waits for an earlier turn of the same person
PING_S = 10.0
POLL_S = 0.1
CHIPS_MOST = 8                # citation chips after one block (one for each site)
CHIP_SOURCES_MOST = 30        # sources one chip counts
ITEMS_MOST = 600              # links one search of a scroll session may grow to (appstore.service.ITEMS_A_SEARCH)
SEED_ASKS = 3                 # the chat's last questions a session started from it searches by
SEED_MOST = 60                # cards a session started from a chat begins with
RUN_KEY = "  runs"            # the rules stream's own key for the newest runs (no id of the app's has a space)
TASK_CHAT = "task"            # the conversation state of a scheduled task's run (never a chat's; mvp86)
FEED_CHAT = "feed"            # the conversation state of self-feed searches (never a chat's)
CHAT_ID = re.compile(r"^[A-Za-z0-9_-]{1,80}$")   # the same shape as every id of the workspace
ROUTES = ("/app/chat", "/app/feedback", "/app/feed-search", "/app/suggestion-feedback", "/app/status")
# mvp62: the workspace's routes carry ids; each id is checked against this shape before it is used for anything
_ID = r"([A-Za-z0-9_-]{1,80})"
WS_ROUTES = (("snapshot", re.compile(r"^/app/workspace$")),
             ("changes", re.compile(r"^/app/workspace/changes$")),
             ("file", re.compile(rf"^/app/workspace/context/{_ID}/file$")),
             ("turns", re.compile(rf"^/app/workspace/chats/{_ID}/turns$")),
             ("turn", re.compile(rf"^/app/workspace/chats/{_ID}/turns/{_ID}$")),
             # mvp64: the personal context as the app defines it (VITE_CONTEXT_URL=<this server>/app/context)
             # mvp75: what changed, as server-sent events, for the stores that listen (VITE_*_LIVE=1)
             ("workspace-events", re.compile(r"^/app/workspace/events$")),
             ("history-events", re.compile(r"^/app/history/events$")),
             ("rules-events", re.compile(r"^/app/rules/events$")),
             ("context", re.compile(r"^/app/context$")),
             ("context-changes", re.compile(r"^/app/context/changes$")),
             ("context-events", re.compile(r"^/app/context/events$")),
             ("context-history", re.compile(r"^/app/context/history$")),
             ("context-backups", re.compile(r"^/app/context/backups$")),
             ("context-restore", re.compile(rf"^/app/context/backups/{_ID}/restore$")),
             ("context-tidy", re.compile(r"^/app/context/tidy$")),      # mvp96 (W-B6), only with MVP_MEMORY_TIDY=1
             # mvp69 (step 5): the Rules page (VITE_RULES_URL=<this server>/app) and the search
             # (VITE_SEARCH_URL=<this server>/app/search), in the app's own shapes (appstore/rules_port.py)
             ("rules", re.compile(r"^/app/rules$")),
             ("rule-templates", re.compile(r"^/app/rule-templates$")),
             ("rule", re.compile(rf"^/app/rules/{_ID}$")),
             ("rule-seen", re.compile(rf"^/app/rules/{_ID}/seen$")),
             ("rule-run", re.compile(rf"^/app/rules/{_ID}/run$")),
             ("rule-runs", re.compile(rf"^/app/rules/{_ID}/runs$")),
             ("rule-run-seen", re.compile(rf"^/app/rules/{_ID}/runs/{_ID}/seen$")),
             ("rule-run-answer", re.compile(rf"^/app/rules/{_ID}/runs/{_ID}/answer$")),
             ("rule-allowed", re.compile(rf"^/app/rules/{_ID}/allowed/{_ID}$")),
             ("search", re.compile(r"^/app/search$")),
             # mvp82 (app-branch C-B10 to C-B12, H-B6): the app's settings, and what its use cost
             ("settings", re.compile(r"^/app/settings$")),
             # mvp83 (app-branch C-B1, S-B1): stop the turn or the search in hand
             ("cancel", re.compile(rf"^/app/chat/{_ID}/cancel$")),
             ("cancel-search", re.compile(r"^/app/feed-search/cancel$")),
             ("usage", re.compile(r"^/app/usage$")),
             # mvp72 (step 6; A-038): an import as one job of stages (importjob.py), the sessions estimated from
             # the export (VITE_HISTORY_URL=<this server>/app/history) and the two sources as the app's plugins
             # (VITE_PLUGINS_URL=<this server>/app)
             # mvp74 (A-040): what is on a board, saved whole (VITE_BOARDS_URL=<this server>/app/boards)
             ("boards", re.compile(r"^/app/boards$")),
             ("board", re.compile(rf"^/app/boards/{_ID}$")),
             ("imports", re.compile(r"^/app/imports$")),
             ("imports-resume", re.compile(r"^/app/imports/resume$")),
             ("imports-consent", re.compile(r"^/app/imports/consent$")),
             # mvp80 (plan B5; A-046): the tracker's three read-only ops (VITE_TRACKER_URL=<this server>/app/tracker)
             ("tracker", re.compile(r"^/app/tracker/(history_stats|history_day|history_trends)$")),
             # mvp81 (plan B7; A-048, Proposed): the board's helpers, only with MVP_BOARD_AGENTS=1
             # (VITE_BOARD_ROUTER_URL=<this server>/app/board-agents/route, VITE_BOARD_ASK_URL=.../ask,
             # VITE_BOARD_CHANGE_URL=.../propose)
             ("board-agent", re.compile(r"^/app/board-agents/(route|ask|propose)$")),
             ("history-sessions", re.compile(r"^/app/history/sessions$")),
             ("history-session", re.compile(rf"^/app/history/sessions/{_ID}$")),
             ("history-digest", re.compile(rf"^/app/history/sessions/{_ID}/digest$")),
             ("history-session-end", re.compile(rf"^/app/history/sessions/{_ID}/end$")),
             ("history-session-chat", re.compile(rf"^/app/history/sessions/{_ID}/chats/{_ID}$")),
             ("history-digests", re.compile(r"^/app/history/digests$")),
             ("history-delete", re.compile(r"^/app/history/delete(-count)?$")),   # mvp103 (A-054)
             # mvp95 (app-branch H-B5, H-B9): the accounts the person says are their own
             ("history-own-accounts", re.compile(r"^/app/history/own-accounts$")),
             ("history-own-account", re.compile(rf"^/app/history/own-accounts/{_ID}$")),
             ("plugins", re.compile(r"^/app/plugins$")),
             ("plugins-catalog", re.compile(r"^/app/plugins/catalog$")),
             ("plugins-events", re.compile(r"^/app/plugins/events$")),
             ("plugin", re.compile(rf"^/app/plugins/{_ID}$")),
             ("plugin-history", re.compile(rf"^/app/plugins/{_ID}/history$")),
             ("plugin-install", re.compile(rf"^/app/plugins/{_ID}/install$")),
             ("plugin-connect", re.compile(rf"^/app/plugins/{_ID}/connect$")),
             ("plugin-connection", re.compile(rf"^/app/plugins/{_ID}/connection$")),
             ("plugin-permissions", re.compile(rf"^/app/plugins/{_ID}/permissions$")))
SESSION_BODY = 256_000            # one session the app measured itself
RULE_BODY = 20_000               # one new rule or one change to a rule
SEARCH_KINDS = ("chat", "scroll", "project", "rule", "board")


def RP_NOT_BUILT():   # noqa: N802 - read when asked, like the other late imports of this module
    from ..appstore import rules_port
    return rules_port.NOT_BUILT
CONTEXT_CHANGE_BYTES = 400_000   # one change to the personal context (an editor's save of many lines)
EVENTS_BEAT_S = 15               # an event stream says it is alive this often (and so notices a page that left)
EVENTS_MOST = 24                 # event streams held open at once (mvp75: five stores a page may listen to)
EVENTS_POLL_S = 1.0              # how often a stream looks for a change (mvp75)


def on():
    return os.environ.get("MVP_APP_API", "").strip() == "1"


def projects_on():
    """mvp76 (A-041, accepted 3 Dec): a chat reads its project (instructions, texts, its own lines, the memory
    switch) with MVP_APP_PROJECTS=1. Off by default until the consent text names the text a person adds to a
    project (docs/07-privacy-and-safety.md)."""
    return os.environ.get("MVP_APP_PROJECTS", "").strip() == "1"


PROJECT_INSTRUCTIONS = 4000      # characters of a project's instructions a chat reads
PROJECT_TEXT = 2000              # of one pasted text or text file
PROJECT_TEXTS = 5000             # of all of them together
PROJECT_PARENTS = 5              # how far up a sub-project's lines are read
TEXT_FILES = (".txt", ".md", ".markdown", ".csv", ".json", ".yaml", ".yml")


def origins():
    return {x.strip().rstrip("/") for x in (os.environ.get("MVP_APP_ORIGINS") or ORIGINS_DEFAULT).split(",")
            if x.strip()}


def chat_id_of(value):
    """The app makes chat ids; one of another shape is not used as a key."""
    return value if isinstance(value, str) and CHAT_ID.match(value) else None


# ---------------------------------------------------------------- the answer, as the app's events
def size_words(n):
    """A byte limit in words a person reads: "2 GB", "1.2 MB", "200 KB"."""
    for unit, size in (("GB", 2 ** 30), ("MB", 10 ** 6), ("KB", 10 ** 3)):
        if n >= size:
            v = n / size
            return f"{v:.1f}".rstrip("0").rstrip(".") + " " + unit
    return f"{n} bytes"


RULE_PREVIEW_MAX = 4000
NOTE_ACTIONS = ("added", "changed", "removed", "suggested")


def context_notes(changes):
    """mvp83 (app-branch C-B6): what a sent answer changed in the personal context, in the shape the app's note
    reads: [{action, text, lineId?, to?}]. Only what code applied (notes.ai_apply), never the model's own claim."""
    out = []
    for c in changes or []:
        if not isinstance(c, dict) or c.get("action") not in NOTE_ACTIONS or not str(c.get("text") or "").strip():
            continue
        note = {"action": c["action"], "text": str(c["text"])[:600]}
        if isinstance(c.get("lineId"), str):
            note["lineId"] = c["lineId"]
        if isinstance(c.get("to"), str) and c["to"].strip():
            note["to"] = c["to"][:600]
        out.append(note)
    return out


def cite_of(src):
    """One source of the footer as a CitationSource: a link when it has one, else something known about them."""
    if not isinstance(src, dict):
        return None
    url = src.get("url")
    if src.get("kind") in ("item", "web") and isinstance(url, str) and re.match(r"^https://", url):
        return {"kind": "link", "url": url, "title": str(src.get("title") or "")[:200]}
    if src.get("kind") in ("item", "web"):
        return {"kind": "personal", "title": str(src.get("title") or "")[:200]}
    what = " · ".join(str(x) for x in (src.get("what"), src.get("window")) if x)
    # mvp83 (app-branch C-B9): a sentence that rests only on lines they said or typed: the chip reads "Your words"
    return {"kind": "personal", "title": what[:200] or "Your history",
            **({"verbatim": True} if src.get("kind") == "context" and src.get("verbatim") is True else {})}


TWO_PART_ENDINGS = {"co.uk", "org.uk", "ac.uk", "gov.uk", "com.au", "net.au", "org.au", "edu.au", "co.nz", "co.jp",
                    "co.kr", "co.in", "com.br", "com.cn", "com.hk", "com.sg", "com.mx", "com.tr", "co.za"}
SAME_SITE = {"youtu.be": "youtube.com"}


def site_of(url):
    """The site a link belongs to, as the app's chip names it (app/src/components/chat/sites.ts): the registrable
    domain, a short-link host counted with its site."""
    labels = (urlparse(url).hostname or "").lower().rstrip(".").split(".")
    take = 3 if len(labels) > 2 and ".".join(labels[-2:]) in TWO_PART_ENDINGS else 2
    domain = ".".join(labels[-take:])
    return SAME_SITE.get(domain, domain) or url


def chips_of(cites):
    """The sources of one block as the app's chips: the sources of one site share a chip ("youtube +4"), and what
    is known about the person shares one. Each source once, in the order first named."""
    chips, at, seen = [], {}, set()
    for c in cites:
        if c["kind"] == "link":
            key, same = "site:" + site_of(c["url"]), "link:" + c["url"]
        else:
            key, same = "personal", "personal:" + c.get("title", "")
        if same in seen:
            continue
        seen.add(same)
        if key not in at:
            if len(chips) >= CHIPS_MOST:
                continue
            at[key] = len(chips)
            chips.append({"sources": []})
        if len(chips[at[key]]["sources"]) < CHIP_SOURCES_MOST:
            chips[at[key]]["sources"].append(c)
    return chips


def media_of(src):
    """A source that is a card (an item of theirs, or a find from outside, with a link) as a MediaPreview."""
    url = src.get("url") if isinstance(src, dict) else None
    if not isinstance(url, str) or not re.match(r"^https://", url) or src.get("kind") not in ("item", "web") \
            or src.get("via") == "found":
        return None
    plat = src.get("platform")
    kind = "reel" if plat == "instagram" or "/shorts/" in url else "video" if plat == "youtube" else "article"
    out = {"url": url, "kind": kind, "title": str(src.get("title") or "")[:200] or "Untitled"}
    if src.get("channel"):
        out["creator"] = {"name": str(src["channel"])[:100]}
    if src.get("kind") == "web":
        out["siteName"] = "Not from your history"
    return out


def answer_events(entries):
    """The turn's messages (this server's own thread rows) as ResponseEvents. With a footer: its blocks, each
    followed by the chips of the sources its sentences rest on, then its cards. With none (a line of code's, an
    answer of the setup): the text as paragraphs and each link card."""
    meta = next((m["meta"] for m in entries if m.get("meta")), None)
    out = []

    def para():
        if out and out[-1]["type"] in ("text", "cite"):
            out.append({"type": "paragraph"})
    srcs = {s.get("n"): s for s in (meta or {}).get("sources") or [] if isinstance(s, dict)}
    blocks = (meta or {}).get("blocks") or []
    if meta and blocks:
        for b in blocks:
            text = str(b.get("text") or "").strip()
            if not text:
                continue
            para()
            out.append({"type": "text", "text": text})
            cites = [c for c in (cite_of(srcs.get(n)) for n in list(b.get("refs") or []) + list(b.get("counted") or []))
                     if c]
            if cites:
                out.append({"type": "cite", "citations": chips_of(cites)})
    else:
        for m in entries:
            if m.get("dir") == "out" and not m.get("link") and not m.get("meta") and str(m.get("text") or "").strip():
                for chunk in str(m["text"]).split("\n\n"):
                    if chunk.strip():
                        para()
                        out.append({"type": "text", "text": chunk.strip()})
    if meta:
        for n, s in sorted(srcs.items(), key=lambda kv: kv[0] or 0):
            card = media_of(s)
            if card:
                out.append({"type": "media", "id": f"m{n}", "media": card})
    else:
        k = 0
        for m in entries:
            link = m.get("link") if m.get("dir") == "out" else None
            if isinstance(link, dict) and re.match(r"^https://", str(link.get("url") or "")):
                k += 1
                plat = link.get("platform")
                out.append({"type": "media", "id": f"m{k}", "media": {
                    "url": link["url"], "title": str(link.get("title") or "")[:200] or "Untitled",
                    "kind": "reel" if plat == "instagram" else "video" if plat == "youtube" else "article"}})
    return out, meta


def feed_items(entries, exclude=()):
    """The cards of a links-only answer as the self-feed's results: each a link with what is known about it. `id`
    names the card on this server (the footer's message and the source's number), for its rating."""
    meta_row = next((m for m in entries if m.get("meta")), None)
    if meta_row is None:
        return [], None
    gone = {str(u).strip().rstrip("/") for u in exclude or () if isinstance(u, str)}
    items = []
    for s in meta_row["meta"].get("sources") or []:
        card = media_of(s)
        if not card or card["url"].rstrip("/") in gone:
            continue
        row = {"id": f"{meta_row['ref']}.{s.get('n')}", "url": card["url"], "title": card["title"]}
        if s.get("channel"):
            row["source"] = str(s["channel"])[:100]
        items.append(row)
    return items, meta_row


def card_src(s):
    """A card's source as this server keeps it with a scroll session: what its rating needs, and nothing drawn."""
    return {k: s[k] for k in ("kind", "item_id", "video_id", "url", "title", "channel", "platform") if s.get(k) is not None}


def card_key(s):
    """What makes two cards the same item (as brain/links.key, read from a kept source)."""
    if s.get("kind") == "web":
        k = s.get("video_id") or s.get("url")
        return "out:" + str(k) if k else None
    return s.get("item_id")


def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


# ---------- mvp75: what each listening store is told ----------
# A topic: (state, events, first). `state(ch, person)` is what the store holds now, in a form two of which can be
# compared; `events(ch, person, before, now)` are the app's own events for the difference; `first` is sent once.
def _ws_state(ch, person):
    return ch.kept.moved(person["handle"])


def _ws_events(ch, person, before=None, now=None):
    return [ch.snapshot(person["handle"])]       # the workspace's stream carries the snapshot whole


def _rules_state(ch, person):
    """Each record, and under RUN_KEY each one's newest run (mvp87, app-branch R-B2)."""
    rules = {r["id"]: r for r in ch.rules.list(person)}
    runs = {}
    for i, r in rules.items():
        if r.get("status") == "draft":
            continue
        try:
            got = ch.rules.runs(person, i, None, 1)["runs"]
        except Exception:  # noqa: BLE001 - the record is still told
            got = []
        if got:
            runs[i] = got[0]
    return dict(rules, **{RUN_KEY: runs})


def _rules_events(ch, person, before, now):
    was, new = before.get(RUN_KEY) or {}, now.get(RUN_KEY) or {}
    return ([{"type": "rule", "rule": r} for i, r in now.items() if i != RUN_KEY and before.get(i) != r]
            + [{"type": "rule.removed", "id": i} for i in before if i != RUN_KEY and i not in now]
            # a run began or ended (a timed one too): its record, as GET .../runs lists it
            + [{"type": "run", "run": r} for i, r in new.items()
               if (was.get(i) or {}).get("id") != r["id"] or (was.get(i) or {}).get("status") != r["status"]])


def _plugins_state(ch, person):
    from .. import importjob as IJ
    from ..appstore import plugins_port as PP
    state = {"p:" + p["id"]: p for p in PP.Plugins(ch.bot).list(person)}
    state.update({"i:" + i["id"]: i for i in IJ.view(ch.bot.store, person["handle"])})
    return state


def _plugins_events(ch, person, before, now):
    from ..appstore import plugins_port as PP
    out, plugins = [], PP.Plugins(ch.bot)
    for k, v in now.items():
        if before.get(k) == v:
            continue
        if k.startswith("p:"):
            out.append({"type": "plugin", "plugin": v})
            try:
                out.append({"type": "connection", "id": v["id"], "connection": plugins.connection(person, v["id"])})
            except Exception:  # noqa: BLE001 - the record was sent; its steps are read again by the page
                pass
        else:
            # an import's stage moved: no event of the app's has this shape yet (A-037)
            out.append({"type": "import", "import": v})
    return out


def SES_OFF(bot, person):
    """mvp90: the platforms whose history this person switched off (a kept digest that names one is not served)."""
    from .. import sessions as SES
    return SES.off_of(bot.store, person["handle"])


def _digest_flags(ch, person, recs):
    """app-branch H-B1: each session's record says whether it has a digest, so the app reads one only when there
    is one. Nothing is said while the switch is off."""
    from .. import sessiondigest as SD
    if not SD.on():
        return recs
    writing = ch.digest_writing(person["handle"])
    off = SES_OFF(ch.bot, person)
    return [dict(r, digest=SD.flag(person, r["id"], writing, off)) if isinstance(r, dict) and r.get("id") else r
            for r in recs]


def _history_state(ch, person):
    from .. import sessions as SES
    lib = person.get("library")
    try:
        built = os.stat(os.path.join(SES.folder(lib), "meta.json")).st_mtime_ns if lib else None
    except OSError:
        built = None
    from .. import sessiondigest as SD
    h = person["handle"]
    ended, tied = {}, {}
    if SES.live():                                      # mvp78 (A-043 Proposed): which have ended, which chats are tied
        SES.end_due(ch.bot.store, h)
        ended = {i: st["ended_at"] for i, st in ch.bot.store.app_session_states(h).items()}
        for r in ch.bot.store.session_chats(h):
            tied[r["session_id"]] = tied.get(r["session_id"], ()) + (r["chat_id"],)
    return {"built": built, "app": ch.bot.store.app_sessions_marks(h), "ended": ended, "tied": tied,
            "digests": SD.marks(lib) if lib and SD.on() else {},
            "failed": SD.failed(ch.bot.store, person, ch.bot.clock()) if SD.on() else {}}


def _history_events(ch, person, before, now):
    out = []
    if before["built"] != now["built"]:
        out.append({"type": "resync"})                # the estimated sessions were built again: read the list again
    from .. import sessions as SES
    live, told = SES.live(), set()

    def tell(i):
        if i not in told:
            told.add(i)
            rec = SES.one(ch.bot, person, i, ch.kept)
            if rec:
                out.append({"type": "session", "session": _digest_flags(ch, person, [rec])[0]})

    for i, at in now["app"].items():
        if before["app"].get(i) != at:
            if live:
                tell(i)
                continue
            row = ch.bot.store.app_session(person["handle"], i)
            if row:
                out.append({"type": "session", "session": SES.served(json.loads(row["record"]))})
    if live:
        for i, at in now.get("ended", {}).items():       # a session ended: once, with when its items last changed
            if at is not None and before.get("ended", {}).get(i) is None and i in now["app"]:
                tell(i)
                out.append({"type": "session.ended", "id": i, "endedAt": SES._iso(at)})
        for i in set(now.get("tied", {})) | set(before.get("tied", {})):
            if now.get("tied", {}).get(i) != before.get("tied", {}).get(i) and before["built"] == now["built"]:
                tell(i)                                  # a chat tied to it, or let go
    out += [{"type": "session.removed", "id": i} for i in before["app"] if i not in now["app"]]
    from .. import sessiondigest as SD
    for sid, at in now.get("digests", {}).items():       # mvp77: a digest written, in the app's own event
        if before.get("digests", {}).get(sid) != at:
            got = SD.kept(person, sid, SD.never_of(ch.bot, person["handle"]), SES_OFF(ch.bot, person))
            if got:
                out.append({"type": "digest", "digest": got})
    for sid, why in now.get("failed", {}).items():
        if before.get("failed", {}).get(sid) != why:
            out.append({"type": "digest.failed", "sessionId": sid, "error": why[1]})
    return out


TOPICS = {"workspace-events": (_ws_state, _ws_events, _ws_events),
          "rules-events": (_rules_state, _rules_events, None),
          "plugins-events": (_plugins_state, _plugins_events, None),
          "history-events": (_history_state, _history_events, None)}


class AppChannel(WebChannel):
    """WebChannel, plus the app's routes under /app/. The test page still works beside it."""
    join_seconds = 0.05   # one request of the app is one message: nothing to join it with

    def __init__(self, *a, **kw):
        self.app_locks = {}
        self.app_busy = set()      # people with a request of the app in hand: the page's own messages are refused
        self.app_asked = {}        # person -> requests of the app begun and not yet over (waiting ones too)
        self.app_session_locks = {}
        self.app_now_kind = {}     # person -> "chat" or "session": which of the two that is
        self.app_streams = 0       # event streams held open (mvp64)
        self.stopping = False
        self.app_now = {}          # person -> the chat or scroll session whose request is being answered right now
        self.app_gone = {}         # person -> chats deleted while one of those ran
        self.kept = None           # mvp62: what the app keeps for the person (appstore.service.Service)
        self.rules = None          # mvp69: the Rules page and the search (appstore.rules_port.Rules)
        super().__init__(*a, **kw)

    def attach(self, bot):
        """mvp62: the app's own records are kept beside the bot's store, behind appstore's interface. The person's
        "delete my data" clears them too (store.delete_person_data, whatever the channel), and a deleted chat takes
        its conversation state with it."""
        super().attach(bot)
        from .. import brainwire as BW
        from ..appstore import port, service, sqlite
        self.kept = service.Service(port.Router(sqlite.SqliteAdapter(sqlite.beside(bot.store.path))),
                                    on_chats_gone=lambda h, chats: self._chats_gone(BW, h, chats))
        from ..appstore import rules_port
        self.rules = rules_port.Rules(bot, self.kept)
        self.rules.tasks.runner = self.task_run      # mvp86 (A-045 stage 1): a task's run goes through this channel
        # mvp64: the personal context is the app's: the chat core's document reads and writes it (brain/notes.py)
        if on():
            from ..appstore import notes_port
            bot.store.context_port = notes_port.NotesPort(lambda: self.kept.context, self._context_evidence,
                                                          self._project_scope, self._project_sheet)
            self.kept.context.seed = notes_port.seed_from(bot.store)
            from .. import brainwire as BW
            bot.store.line_judge = BW.LineJudge(bot)   # mvp66: the small models' say on a line about to be kept

    def _context_evidence(self, h):
        """Where a line the chat core writes came from, as the app names it: the chat or scroll session in hand."""
        ident = self.app_now.get(h)
        if not ident:
            return None
        return [{"kind": self.app_now_kind.get(h) or "chat", "id": ident}]

    # ---------- mvp76 (A-041): the project of the chat in hand ----------
    def _project_for(self, h, chat, options):
        """Which project a chat's turn runs in: the chat's own record says; a chat this server has no record of
        yet may name one in its request, when it is a project this server holds. -> its id or None."""
        if not projects_on():
            return None
        snap = self.kept.snapshot(h)
        rec = next((c for c in snap["chats"] if c["id"] == chat), None)
        pid = rec.get("projectId") if rec else (options or {}).get("projectId") if isinstance(options, dict) else None
        return pid if isinstance(pid, str) and any(p["id"] == pid for p in snap["projects"]) else None

    def _project_scope(self, h):
        pid = self.__dict__.get("app_project", {}).get(h)
        if not pid:
            return None
        by = {p["id"]: p for p in self.kept.snapshot(h)["projects"]}
        if pid not in by:
            return None
        chain, at = [], pid
        while at in by and at not in chain and len(chain) <= PROJECT_PARENTS:
            chain.append(at)
            at = by[at].get("parentId")
        return {"project": pid, "chain": chain, "memory": by[pid].get("useAccountMemory") is not False}

    def _project_sheet(self, h):
        """What the project gives its chats: its name, the person's instructions, and the texts they added.
        Every string neutralised and clipped. A file that is not plain text is named as not read."""
        from ..brain import results as R
        sc = self._project_scope(h)
        if not sc:
            return None
        snap = self.kept.snapshot(h)
        p = next(x for x in snap["projects"] if x["id"] == sc["project"])
        out = {"name": R.neutral(p.get("name") or "", R.NAME_MAX)}
        if (p.get("instructions") or "").strip():
            out["instructions"] = R.neutral(p["instructions"].strip(), PROJECT_INSTRUCTIONS)
        texts, skipped, room = [], [], PROJECT_TEXTS
        for c in snap["context"]:
            if c["projectId"] != sc["project"] or c["kind"] == "folder":
                continue
            name = R.neutral(c.get("name") or "", R.NAME_MAX)
            text = c.get("text") if isinstance(c.get("text"), str) else None
            if text is None and c["kind"] == "file":
                mime = str(c.get("mime") or "")
                if mime.startswith("text/") or str(c.get("name") or "").lower().endswith(TEXT_FILES):
                    got = self.kept.file_get(h, c["id"])
                    if got is not None:
                        text = got[0][:PROJECT_TEXT * 4].decode("utf-8", errors="replace")
            if not text or not text.strip() or room <= 0:
                skipped.append(name)
                continue
            cut = R.neutral(" ".join(text.split()), min(PROJECT_TEXT, room))
            room -= len(cut)
            texts.append({"name": name, "text": cut})
        if texts:
            out["texts"] = texts
        if skipped:
            out["not_read"] = skipped[:20]
        return out

    def _chats_gone(self, BW, h, chats):
        from .. import appsettings as AS
        if AS.get(self.bot.store, h, "removeWithScroll"):
            # A-043, the founder's third answer: separate unless their settings say otherwise. A scroll session's
            # id in the workspace is its id in the history.
            for c in chats:
                self.bot.store.app_session_delete(h, c)
        with self.lock:
            if self.app_asked.get(h, 0):
                # a turn of theirs is running or waiting, and writes the state of the chat in hand when it ends:
                # the chats are forgotten once it is over (_turn_over), while which chat is in hand is still known
                self.app_gone.setdefault(h, set()).update(chats)
                self.bot.store.session_chats_gone(h, chats)   # mvp78: a deleted chat is tied to no session
                return
        with self.bot.lock_for(h):
            BW.chat_forget(self.bot, h, chats)
        self.bot.store.session_chats_gone(h, chats)     # mvp78: a deleted chat is tied to no session

    def _turn_over(self, BW, h):
        """The app's turn has ended: the chats deleted while it ran are forgotten again, now that nothing writes."""
        with self.lock:
            self.app_asked[h] = max(0, self.app_asked.get(h, 0) - 1)
            gone = self.app_gone.pop(h, None) if not self.app_asked[h] else set(self.app_gone.get(h, ()))
        if gone:
            with self.bot.lock_for(h):
                BW.chat_forget(self.bot, h, sorted(gone))

    def close(self):
        self.stopping = True
        try:
            if self.kept is not None:
                self.kept.store.device.close()
        finally:
            super().close()

    # ---------- who ----------
    def rule_made(self, h, rule_id=None, at=None):
        """mvp69 (handler._app_rule): a rule was made (`rule_id`) or one waits for its YES (None). `at`: the waiting
        rule's own moment. A waiting rule gets an id of its own that it keeps once it starts (the app keys its
        records by id); a rule made in a turn of the app keeps its chat."""
        from ..appstore import rules_port as RP
        if self.rules is None:
            return
        with self.lock:
            chat = self.app_now.get(h) if self.app_now_kind.get(h) == "chat" else None
        if rule_id is None:
            self.rules.draft_row(h, chat, at)
            return
        if at:
            self.rules.draft_became(h, rule_id, at)
        self.rules.made_in(h, RP.rid(rule_id), chat)

    def app_person(self):
        """The one person this server answers the app for, or None."""
        h = (os.environ.get("MVP_APP_HANDLE") or "").strip()
        if not h or self.bot is None:
            return None
        try:
            from ..handler import norm_handle
            h = norm_handle(h)
        except Exception:  # noqa: BLE001
            pass
        p = self.bot.store.person(h)
        return dict(p) if p else None

    def app_lock(self, h):
        with self.lock:
            return self.app_locks.setdefault(h, threading.Lock())

    def post_message(self, handle, text, _app=False):
        if not _app and handle in self.app_busy:
            return   # a request of the app is in hand for this person: the page's message would be joined to it
        # mvp73: a message of the app's chat was measured at its own limit already (CHAT_PROMPT_MAX), never cut
        return super().post_message(handle, text, CHAT_PROMPT_MAX) if _app else super().post_message(handle, text)

    def _idle(self, h, seconds):
        end = time.monotonic() + seconds
        while time.monotonic() < end:
            with self.lock:
                if not self.busy.get(h, 0):
                    return True
            time.sleep(POLL_S)
        return False

    # ---------- one turn for the app ----------
    def app_search(self, person, text, outside=None, chat=None, page=None):
        return self._asked(person, self._app_search, person, text, outside, chat, page)

    def app_turn(self, person, text, chat, links=None, outside=None, fresh=False, tick=None, options=None):
        return self._asked(person, self._app_turn, person, text, chat, links, outside, fresh, tick, options)

    def _asked(self, person, run, *args):
        """Runs one request of the app, counted from before it waits its turn until it is over (_turn_over)."""
        from .. import brainwire as BW
        h = person["handle"]
        with self.lock:
            self.app_asked[h] = self.app_asked.get(h, 0) + 1
        try:
            return run(*args)
        finally:
            self._turn_over(BW, h)

    def _app_search(self, person, text, outside=None, chat=None, page=None):
        """One self-feed search: the links-only mode of the chat core, asked directly. The words of a search box never
        reach the handler, so none of them is read as a command ("stop", "delete my data", a yes to something open).
        `chat`: a scroll session's id: its searches share one conversation, so "more like this" has a subject.
        `page`: {"skip", "replay"?, "verdict"?, "earlier"?} for a further page of a search (brainwire.turn_scope).
        -> {"rows": this server's thread rows of the answer, "out": what a further page needs} or None (the chat
        core did not take it, or was busy)."""
        from .. import brainwire as BW
        h = person["handle"]
        with self.app_lock(h):
            if not self._idle(h, QUEUE_WAIT_S):
                return None
            with self.lock:
                self.app_busy.add(h)
                self.app_now[h], self.app_now_kind[h] = chat, "session"
            try:
                with self.bot.lock_for(h):
                    now = self.bot.clock()
                    who = self.bot.store.person(h)
                    if not who or who["paused"]:
                        return None
                    # a replayed page is no new message of theirs: it never joins the session's conversation
                    if chat is not None and not (page or {}).get("replay"):
                        BW.chat_scope(self.bot, h, chat)
                    else:
                        BW.chat_scope(self.bot, h, FEED_CHAT, fresh=True)
                    BW.turn_scope(self.bot, h, dict(page or {}, links=True, outside=outside))
                    BW.cancel_arm(self.bot, h)
                    tl = self.bot._tl   # what the handler sets for a message it takes (handler.on_message)
                    tl.received, tl.sens_said, tl.norm_of = None, False, None
                    tl.msg_t0, tl.brain_tried, tl.brain_last = time.monotonic(), False, None
                    n = next(self._ids)
                    with self.lock:   # their words, on this server's own thread: a card's rating reads them from here
                        mark = len(self.threads.setdefault(h, []))
                        self.threads[h].append({"id": n, "ref": f"web-{self.stamp}-{n}", "dir": "in", "text": text,
                                                "at": now.isoformat(), "reaction": None})
                    ref = BW.try_turn(self.bot, dict(who), text, now, "APP", "ask")
                    out = (BW.turn_scope_of(self.bot, h) or {}).get("out")
                with self.lock:
                    self.steps.pop(h, None)
                    rows = [dict(m) for m in self.threads.get(h, [])[mark + 1:] if m.get("dir") == "out"]
                return {"rows": rows, "out": out} if ref is not None else None
            finally:
                BW.turn_scope(self.bot, h, None)
                with self.lock:    # (with the stop's own flag: an ask to stop never outlives its request)
                    self.app_now.pop(h, None)
                    self.app_now_kind.pop(h, None)
                    self.app_busy.discard(h)
                    BW.cancel_arm(self.bot, h)

    SEARCH_WHY = {
        "consent": "Search needs your agreement first. Open a new chat, send any message, and answer what it asks.",
        "open": "Something is waiting for your answer in a chat. Answer it there, then search again.",
        "no_key": "This server has no Claude key, so the search cannot run.",
        "switch": "The chat core is switched off for this person on this server, so the search cannot run.",
        "cap": "Today's limit is used up. Try again tomorrow.",
        "claude_cap": "This server's spending limit is used up, so the search cannot run.",
    }

    def _why_no_search(self):
        """mvp99: why the feed search did not run, in words the person can act on, where code knows (the chat core
        was never asked: brainwire.not_eligible); else the plain line."""
        last = getattr(self.bot._tl, "brain_last", None) or {}
        why = last.get("reason")
        return self.SEARCH_WHY.get(why, "The search could not run just now. Try again.")

    def _app_turn(self, person, text, chat, links=None, outside=None, fresh=False, tick=None, options=None):
        """Runs one message of the app through the handler and returns this server's thread rows of its answer
        (None when the person's earlier turn never ended). `chat`: the conversation state it runs in; `links`:
        the links-only mode for this turn; `outside` False: no search outside their history in this turn;
        `tick(steps)`: called while it runs with the step lines so far."""
        from .. import brainwire as BW
        h = person["handle"]
        with self.app_lock(h):
            if not self._idle(h, QUEUE_WAIT_S):
                return None
            with self.lock:
                self.app_busy.add(h)
                self.app_now[h], self.app_now_kind[h] = chat, "chat"
            try:
                project = self._project_for(h, chat, options)     # read outside this channel's lock
                with self.lock:
                    self.__dict__.setdefault("app_project", {})[h] = project
                with self.bot.lock_for(h):
                    BW.chat_scope(self.bot, h, chat, fresh=fresh)
                    # mvp67: the app's model and effort pickers go with this one turn (brainwire.pick_of)
                    # mvp69: the permission picker goes with it too ("manual": a rule waits for a YES; handler)
                    # mvp70: Manual unless the app says "auto" in so many words (the founder, 3 Dec)
                    perm = (options or {}).get("permission") if isinstance(options, dict) else None
                    BW.turn_scope(self.bot, h, {"links": links, "outside": outside, "pick": BW.pick_of(options),
                                                "permission": "auto" if perm == "auto" else "manual"})
                    before = BW.last_run(self.bot, h)
                    BW.cancel_arm(self.bot, h)
                with self.lock:
                    mark = len(self.threads.get(h, []))
                self.post_message(h, text, _app=True)
                end = time.monotonic() + TURN_WAIT_S
                while time.monotonic() < end:
                    with self.lock:
                        busy = self.busy.get(h, 0)
                        steps = [r["text"] for r in self.steps.get(h, [])]
                    if tick is not None:
                        tick(steps)
                    if not busy:
                        break
                    time.sleep(POLL_S)
                else:
                    self._idle(h, TURN_WAIT_S)   # the scope below is not lifted under a turn still running
                with self.lock:
                    rows = [dict(m) for m in self.threads.get(h, [])[mark + 1:] if m.get("dir") == "out"]
                with self.bot.lock_for(h):
                    run = BW.last_run(self.bot, h)
                # a line of code's (no run of the chat core) leaves the earlier run in hand: nothing to rate
                return {"rows": rows, "run_id": run if run != before else None,
                        "stopped": BW.cancel_asked(self.bot, h)}
            finally:
                BW.turn_scope(self.bot, h, None)
                with self.lock:    # (with the stop's own flag: an ask to stop never outlives its request)
                    self.app_now.pop(h, None)
                    self.app_now_kind.pop(h, None)
                    self.__dict__.get("app_project", {}).pop(h, None)
                    self.app_busy.discard(h)
                    BW.cancel_arm(self.bot, h)

    # ---------- mvp86 (A-045 stage 1; app-branch R-B5): a scheduled task's run ----------
    @staticmethod
    def tasks_on():
        from ..appstore import tasks_port as TP
        return TP.on()

    def tasks_tick(self, now):
        """Called by the scheduler: every task whose time has come runs once. Nothing here waits for a person: when
        a request of theirs is in hand, or a message of theirs is being handled, the run is put off and tried at a
        later tick, and the other people's sends go on."""
        from ..appstore import tasks_port as TP
        if self.rules is None or not TP.on():
            return 0
        ran = 0
        for h, ident in self.rules.tasks.due(now):
            person = self.bot.store.person(h)
            if not person:
                continue
            mine, theirs = self.app_lock(h), self.bot.lock_for(h)
            if not theirs.acquire(blocking=False):
                continue                    # a message of theirs is being handled: it stays due, nothing is written
            try:
                if not mine.acquire(blocking=False):
                    self.rules.tasks.put_off(person, ident, now)
                    continue
                try:
                    if self._task_run(person, ident, "scheduled", None, wait=0.0) is None:
                        self.rules.tasks.put_off(person, ident, now)
                    else:
                        ran += 1
                finally:
                    mine.release()
            finally:
                theirs.release()
        return ran

    def task_run(self, person, ident, kind="manual", key=None):
        """A run the person asked for on the page. The caller holds their app lock (the route does)."""
        return self._task_run(person, ident, kind, key, wait=QUEUE_WAIT_S)

    def _task_run(self, person, ident, kind, key, wait):
        """One run of a task: its prompt through the chat core, asked directly (as a self-feed search is), with the
        read tools alone and no search outside their history. The prompt never reaches the handler, so no word of
        it is read as a command, and it is kept nowhere as a message of theirs. The answer is kept as a turn of the
        task's own chat. -> the run as kept, or None (a turn of theirs is being answered: nothing was started).
        `wait` 0: a timed run, whose caller holds the person's lock already and never waits for it."""
        from .. import brainwire as BW
        from ..appstore import blocks as BL
        tasks, h = self.rules.tasks, person["handle"]
        if wait and not self._idle(h, wait):
            return None
        with self.lock:
            if self.busy.get(h, 0) or h in self.app_busy:
                return None
            self.app_busy.add(h)
            self.app_now_kind[h] = "task"        # no chat or session of theirs is in hand (app_in_hand)
        run = None
        try:
            with self.bot.lock_for(h):
                try:
                    now = self.bot.clock()
                    row = tasks.row(h, ident)
                    if not row:
                        return None
                    over = tasks.many(h, now)
                    run = tasks.claim(person, ident, now, kind, key)     # before any request: never run twice
                    if run is None:
                        return None
                    who = self.bot.store.person(h)
                    if not who or who["paused"]:
                        return tasks.finish(person, ident, run["id"], "failed", why="paused")
                    if over:
                        return tasks.finish(person, ident, run["id"], "failed", why="many")
                    BW.chat_scope(self.bot, h, TASK_CHAT, fresh=True)   # no chat's thread, window or opened topic
                    # mvp102: the model picked for the task goes with its run (followed while the pickers are on)
                    picked = (tasks.row(h, ident) or {}).get("model")
                    BW.turn_scope(self.bot, h, {"task": True, "links": False, "outside": False,
                                                "permission": "manual",
                                                **({"pick": BW.pick_of({"model": picked})} if picked else {})})
                    BW.cancel_arm(self.bot, h)
                    tl = self.bot._tl   # what the handler sets for a message it takes (this thread: the scheduler's)
                    tl.received, tl.sens_said, tl.norm_of = None, False, None
                    tl.msg_t0, tl.brain_tried, tl.brain_last = time.monotonic(), False, None
                    for k in ("in_split", "merged_text", "setup_text", "code_only"):
                        setattr(tl, k, None)
                    tl.lang = None
                    why = BW.not_eligible(self.bot, dict(who), now)
                    if why is not None:    # said on the run's record, never as a line in a chat
                        return tasks.finish(person, ident, run["id"], "failed",
                                            why=why if why in ("cap", "claude_cap", "consent", "switch", "no_key")
                                            else "cut")
                    with self.lock:
                        mark = len(self.threads.setdefault(h, []))
                    # mvp89: a run is not an answer in their own chat. What "email me that" would act on there
                    # is put back as it was once the run is over.
                    st = self.bot.store
                    before = st.last_answer(h)
                    none = object()
                    held = {k: st.get_state(f"{k}:{h}", none) for k in ("lines", "linekinds", "facts")}
                    try:
                        ref = BW.try_turn(self.bot, dict(who), row["text"], now, "TASK", "ask")
                        after = st.last_answer(h)
                    finally:
                        st.put_back_last_answer(h, before)
                        for k, v in held.items():      # one that was not there is taken away again, not set empty
                            st.del_state(f"{k}:{h}") if v is none else st.set_state(f"{k}:{h}", v)
                    answer_run = after["run_id"] if after and (not before or after["run_id"] != before["run_id"]) \
                        else None
                    last = getattr(tl, "brain_last", None) or {}
                    turn = last.get("turn")
                    ask = (getattr(turn, "proposed", None) or {}).get("action")
                    said = getattr(turn, "proposed_problem", None)
                    cost = (last.get("rec") or {}).get("cost_usd") if isinstance(last.get("rec"), dict) else None
                    with self.lock:
                        self.steps.pop(h, None)
                        rows = [dict(m) for m in self.threads.get(h, [])[mark:] if m.get("dir") == "out"]
                        # what it said is the task chat's alone: it never stands in their own thread
                        del self.threads[h][mark:]
                    if ref is None or last.get("decision") != "sent" or last.get("line") or not rows:
                        # no answer the check let through: a line of code's, if one was written, is not kept as one
                        return tasks.finish(person, ident, run["id"], "failed", why="none", cost=cost)
                    events, _meta = answer_events(rows)
                    at, blocks = time.time() * 1000, []
                    for ev in events:
                        blocks = BL.apply(blocks, ev, at)
                    return tasks.finish(person, ident, run["id"], "succeeded", blocks=BL.settle(blocks, at),
                                        cost=cost, ask=ask, answer_run=answer_run, said=said)
                except Exception as e:  # noqa: BLE001 - the type only; the run is closed as not finished
                    print(f"task run: {type(e).__name__}", file=__import__("sys").stderr)
                    return tasks.finish(person, ident, run["id"], "failed", why="cut") if run is not None else None
        finally:
            BW.turn_scope(self.bot, h, None)
            with self.lock:
                self.app_busy.discard(h)
                self.app_now_kind.pop(h, None)
                BW.cancel_arm(self.bot, h)

    def rule_sent(self, person, rule_id, run_id, mark):
        """mvp84 (app-branch R-B9, R-B1; the founder on A-044): what a run of a rule just sent (this thread's rows
        from `mark`) is kept as a turn of the rule's own chat, in the app's shape. Called after the send; nothing
        here can fail the run or send anything."""
        if self.rules is None:
            return None
        from ..appstore import blocks as BL
        h = person["handle"]
        with self.lock:
            rows = [dict(m) for m in self.threads.get(h, [])[mark:] if m.get("dir") == "out"]
        if not rows:
            return None
        events, _meta = answer_events(rows)
        now, blocks = time.time() * 1000, []
        for ev in events:
            blocks = BL.apply(blocks, ev, now)
        return self.rules.sent(person, rule_id, run_id, BL.settle(blocks, now))

    def snapshot(self, h):
        """The workspace as the app reads it: each chat a rule hangs off carries the `rule` flag (worked out here,
        never kept: the app's changes cannot set it)."""
        snap = self.kept.snapshot(h)
        try:
            marked = self.rules.flagged(h) if self.rules is not None else set()
        except Exception:  # noqa: BLE001 - the workspace is served without the icons
            marked = set()
        if marked:
            snap = dict(snap, chats=[dict(c, flags=sorted(set(c.get("flags") or []) | {"rule"}))
                                     if c["id"] in marked else c for c in snap["chats"]])
        return snap

    def rule_card_waits(self, h, pending):
        """mvp83 (app-branch F2): whether this waiting rule was asked for in a chat of the app, so the app shows it
        as a card: it is started from the card (or a plain yes), and another message leaves it waiting."""
        if self.rules is None or (pending.get("payload") or {}).get("page"):
            return False
        from ..appstore import rules_port as RP
        row = self.rules._app(h, RP.DRAFT)
        return bool(row) and row.get("at") == pending.get("at") and bool(row.get("chatId"))

    def rule_waiting(self, h):
        """The moment of the rule waiting for its YES now, or None (read before a turn, to tell a new one after)."""
        try:
            p = self.rules._pending(h) if self.rules is not None else None
        except Exception:  # noqa: BLE001 - no card is the safe reading
            return None
        return p.get("at") if p else None

    def rule_confirm(self, person, chat, before, rows):
        """mvp83 (app-branch C-B6): the rule this turn of this chat left waiting for its YES, as the app's card:
        its id (the one the Rules page lists it under), title, when, and the preview. A rule asked for in a chat
        is previewed by that turn's answer, so the preview is that answer's words. None: no new rule waits."""
        try:
            p = self.rules._pending(person["handle"]) if self.rules is not None else None
            if not p or p.get("at") == before or p["payload"].get("page"):
                return None
            rec = self.rules._draft(person, p)
            if not rec or rec.get("chatId") != chat:
                return None
            words = "\n\n".join(str(m.get("text") or "").strip() for m in rows
                                if m.get("dir") == "out" and not m.get("meta") and str(m.get("text") or "").strip())
            return {"id": rec["id"], "title": rec["title"], "preview": words[:RULE_PREVIEW_MAX], "when": rec["when"]}
        except Exception:  # noqa: BLE001 - the answer still goes out; the rule still waits and is on the Rules page
            return None

    def app_cancel(self, h, ident=None):
        """mvp83 (app-branch C-B1, S-B1): the app stops the turn in hand. `ident`: the chat or scroll session it
        means; None: a search with no session. Only the request in hand is stopped, and only when it is the one
        named: an ask that comes late stops nothing. -> whether one was asked to stop. It ends before its next
        request to the model; nothing is sent, and the next request no longer waits behind it."""
        from .. import brainwire as BW
        with self.lock:
            busy = h in self.app_busy
            now, kind = self.app_now.get(h), self.app_now_kind.get(h)
            if not busy or (ident is not None and now != ident) or (ident is None and (kind != "session" or now)):
                return False
            BW.cancel_ask(self.bot, h)     # under the lock the request's end clears it under
            return True

    # ---- mvp77 (A-042, Proposed): a digest of one session, written when the person asks for it
    def digest_view(self, person):
        """Today's quota, what is being written, and what failed since the server started (in words)."""
        from .. import sessiondigest as SD
        h = person["handle"]
        with self.lock:
            writing = sorted(s for (who, s) in self.__dict__.get("app_digesting", set()) if who == h)
        now = self.bot.clock()
        failed = {s: w[1] for s, w in SD.failed(self.bot.store, person, now).items()}   # kept past a restart
        return {"on": SD.on(), "quota": SD.quota(self.bot.store, person, now), "writing": writing,
                "failed": failed}

    def digest_writing(self, h):
        with self.lock:
            return {s for (who, s) in self.__dict__.get("app_digesting", set()) if who == h}

    def digest_ask(self, person, sid):
        """-> (status, body). 200: one is kept already (free). 202: being written; a `digest` event follows on the
        history stream. Else why not, in words."""
        from .. import brainwire as BW
        from .. import sessiondigest as SD
        h, bot = person["handle"], self.bot
        got = SD.kept(person, sid, SD.never_of(bot, h), SES_OFF(bot, person))
        if got is not None:
            return 200, {"status": "kept", "digest": got}
        flights = self.__dict__.setdefault("app_digesting", set())
        gate = self.__dict__.setdefault("app_digest_lock", threading.Lock())
        with self.lock:
            if (h, sid) in flights:
                return 202, {"status": "writing"}
        if not BW.small_may(bot, h):
            return 403, {"error": "Digests need the chat to be on for you, and room under today's limit."}
        now = bot.clock()
        prov = BW.small(bot, "session_digest")
        if prov is None:
            return 503, {"error": "Digests cannot be written right now."}
        try:
            with self.lock:
                if (h, sid) in flights:
                    return 202, {"status": "writing"}
            with gate:
                taken = SD.take(bot, person, sid, now)   # one at a time: the last of the quota is not shared
        except SD.NoSession:
            return 404, {"error": "That session is not in your history."}
        except SD.Refused as e:
            return e.status, {"error": e.reason, "quota": SD.quota(bot.store, person, now)}
        with self.lock:
            flights.add((h, sid))

        def work():
            # a failure is ours (the model's error, a check that left nothing): the attempt goes back to the quota
            # and what failed is kept in the store, so it is still said after a restart (app-branch H-B2, H-B3)
            try:
                SD.write(bot, person, sid, now, prov, taken=taken)
            except SD.Refused as e:
                with gate:
                    SD.give_back(bot.store, person, now, sid, e.reason)
            except Exception:  # noqa: BLE001 - said in words on the stream; never a crash of the server
                with gate:
                    SD.give_back(bot.store, person, now, sid, "The digest could not be written this time.")
            finally:
                with self.lock:
                    flights.discard((h, sid))
        threading.Thread(target=work, daemon=True, name="session-digest").start()
        return 202, {"status": "writing", "quota": SD.quota(bot.store, person, now)}

    def feed_saw(self, h, meta_row):
        """mvp73: what a search with no session showed, by link, so a later "more" can leave it out early.
        Kept in memory only, as this channel's own thread is: a restart forgets it, and the links are then left
        out of the answer, as before."""
        if not meta_row:
            return
        with self.lock:
            seen = self.__dict__.setdefault("feed_seen", {}).setdefault(h, {})
            for s in meta_row["meta"].get("sources") or []:
                key, url = card_key(s) if isinstance(s, dict) else None, (s or {}).get("url")
                if key and isinstance(url, str):
                    seen.pop(url.rstrip("/"), None)
                    seen[url.rstrip("/")] = key
            for old in list(seen)[:max(0, len(seen) - FEED_SEEN_MOST)]:
                del seen[old]

    def feed_skip(self, h, exclude):
        with self.lock:
            seen = self.__dict__.get("feed_seen", {}).get(h, {})
            return sorted({seen[u] for u in (str(x).strip().rstrip("/") for x in exclude if isinstance(x, str))
                           if u in seen})

    def app_rate_answer(self, person, response_id, rating):
        from .. import brainwire as BW
        kind = {"good": "up", "bad": "down", None: None}.get(rating, "?")
        got = self.kept.response_get(person["handle"], response_id)
        if kind == "?" or got is None:
            return False
        if got.get("run") is None:
            return self.kept.response_rate(person["handle"], response_id, kind)
        with self.bot.lock_for(person["handle"]):
            # `hidden`, `ask`: kept beside the run when the answer went out (its chat may no longer be the one in hand)
            return bool(BW.answer_feedback(self.bot, person, got["run"], kind, self.clock(),
                                           hidden=got["hidden"], ask=got["ask"]))

    def app_rate_card(self, person, item_id, rating):
        kind = {"good": "up", "bad": "down", None: "none"}.get(rating, "?")   # "none": the thumb is taken back
        if kind == "?":
            return False
        h = person["handle"]
        got = self.kept.card_find(h, item_id)
        if got is not None:
            # mvp63: a card of a kept scroll session: its source, its ask and the privacy mark of its search are
            # this server's own, so the thumb is taken after a restart as before it
            from .. import brainwire as BW
            session, row, src = got
            server = row["server"]
            with self.bot.lock_for(h):
                ok = BW.card_feedback(self.bot, h, src, kind if kind in ("up", "down") else None, True,
                                      server.get("ask") or row.get("query") or "", self.clock(),
                                      hidden=bool(server.get("hidden")))
            if ok:
                self.kept.card_mark(h, session, row["id"], item_id, kind)
            return bool(ok)
        ref, _, n = str(item_id or "").rpartition(".")
        if not ref or not n.isdigit():
            return False
        return self.post_feedback(h, ref, int(n), kind)

    def app_progress(self, h, ident, running):
        """The requests of one chat or scroll session still being answered, each with where it stands: "running"
        with the step lines so far (the same lines a chat's stream sends), or "waiting" behind an earlier one."""
        with self.lock:
            mine = self.app_now.get(h) == ident
            # behind another request of theirs; with none in hand, the oldest one here is the one starting
            behind = h in self.app_busy and not mine
            steps = [r["text"] for r in self.steps.get(h, [])] if mine else []
        out = []
        for k, r in enumerate(running):
            first = k == 0 and not behind     # one request runs at a time for a person, the oldest first
            out.append(dict(r, state="running" if first else "waiting", steps=steps if first else []))
        return out

    def app_in_hand(self, h):
        """The request of theirs being answered right now, with its step lines; None when there is none."""
        with self.lock:
            if h not in self.app_busy or self.app_now_kind.get(h) == "task":
                return None             # (mvp86: a task's run is no chat or session of theirs)
            return {"id": self.app_now.get(h), "kind": self.app_now_kind.get(h) or "chat",
                    "steps": [r["text"] for r in self.steps.get(h, [])]}

    # ---------- a scroll session's searches (mvp63) ----------
    def history_lock(self, h):
        with self.lock:
            return self.__dict__.setdefault("app_history_locks", {}).setdefault(h, threading.Lock())

    def session_lock(self, h):
        with self.lock:
            return self.app_session_locks.setdefault(h, threading.RLock())

    def app_session_search(self, person, session, search, query, outside, more=False, from_chat=None, exclude=(),
                           from_response=None):
        """One search of a kept scroll session, a further page of one, or a session started from a chat.
        -> (status, body). The same search asked again is answered from what was kept, never run twice."""
        h, kept = person["handle"], self.kept
        if kept.is_chat(h, session):
            # a search runs in its session's own conversation: never in a chat's, whose thread it would join
            return 400, {"error": "That id is a chat's, not a scroll session's."}
        with self.session_lock(h):   # one at a time for a person: the same search sent twice waits for the first
            row = kept.search_get(h, session, search)
            if row is not None and not more:
                return 200, self._search_body(row, row["items"])
            if row is None and more:
                return 404, {"error": "That search is not kept."}
            if more and not row["more"]:
                return 200, self._search_body(row, [])
            if row is None and not query:
                if from_chat is None:
                    return 400, {"error": "There is nothing to search for."}
                row = self._seed(h, search, from_chat, from_response)
                if row is None:
                    return 404, {"error": "That chat has no answer to start from."}
                key = kept.search_open(h, session, search, row["query"], row["at"])
                if key is None:
                    return 413, {"error": "That session holds no more searches."}
                if not kept.search_close(h, key, row):
                    return 404, {"error": "That session was deleted."}
                return 200, self._search_body(row, row["items"])
            text = ((row["server"].get("ask") or row["query"]) if more else query)[:PROMPT_MAX]
            key = kept.search_open(h, session, search, text, now_iso())
            if key is None:
                return 413, {"error": "That session holds no more searches."}
            try:
                server = dict(row["server"]) if more else {}
                skip = set(server.get("seen") or ())
                if not more and exclude:
                    # links the app says are on screen: left out before the search's row limit, where this
                    # session's own record names their items
                    gone = {str(u).strip().rstrip("/") for u in exclude if isinstance(u, str)}
                    for r in kept.store.rows(h, "scroll_search", session):
                        for it in r["items"]:
                            if it["url"].rstrip("/") in gone:
                                k = card_key(r["server"]["srcs"].get(it["id"]) or {})
                                if k:
                                    skip.add(k)
                page = {"skip": sorted(skip)} if skip else None
                if more and server.get("calls"):
                    page = {"skip": sorted(skip), "replay": server["calls"], "verdict": server.get("verdict"),
                            "earlier": server.get("earlier") or []}
                got = self.app_search(person, text, outside=outside, chat=session, page=page)
            except Exception:
                kept.search_close(h, key)
                raise
            out = (got or {}).get("out")
            if got is None or not isinstance(out, dict) or (more and out.get("grade") == "failed"):
                # the links were never built (the model's request failed, a cap's line went out), or a further
                # page's grades did not come: nothing is kept, so the same search can be asked again
                kept.search_close(h, key)
                return 503, {"error": self._why_no_search()}
            items, meta_row = feed_items(got["rows"], exclude if not more else ())
            srcs = {}
            if meta_row is not None:
                by_n = {s.get("n"): s for s in meta_row["meta"].get("sources") or []}
                for it in items:
                    srcs[it["id"]] = card_src(by_n[int(it["id"].rpartition(".")[2])])
            if more:
                have = {card_key(s) for s in server.get("srcs", {}).values()}
                items = [it for it in items if card_key(srcs[it["id"]]) not in have]
                room = max(0, ITEMS_MOST - len(row["items"]))
                items = items[:room]
                new = dict(row, items=row["items"] + items, total=len(row["items"]) + len(items),
                           more=bool(items) and len(row["items"]) + len(items) < ITEMS_MOST)
                server["srcs"] = dict(server.get("srcs") or {}, **{it["id"]: srcs[it["id"]] for it in items})
                server["seen"] = sorted((skip | set(out.get("seen") or ()) | {card_key(srcs[it["id"]]) for it in items})
                                        - {None})
                if not server.get("calls"):   # a session started from a chat: its first real search was this one
                    server.update(calls=out.get("calls") or [], verdict=out.get("verdict"),
                                  earlier=out.get("earlier") or [])
            else:
                new = {"id": search, "query": query, "options": {"includeOutside": outside is None}, "at": now_iso(),
                       "items": items, "total": len(items), "more": bool(items)}
                if from_chat is not None:
                    new["fromChatId"] = from_chat
                server = {"srcs": srcs, "ask": query, "hidden": bool(((meta_row or {}).get("meta") or {}).get("unlocked")),
                          "calls": out.get("calls") or [], "verdict": out.get("verdict"),
                          "earlier": out.get("earlier") or [],
                          "seen": sorted((set(out.get("seen") or ()) | {card_key(s) for s in srcs.values()}) - {None})}
            new["server"] = server
            if not kept.search_close(h, key, new):
                return 404, {"error": "That session was deleted."}
            return 200, self._search_body(new, items)

    def _search_body(self, row, items):
        # mvp88 (app-branch S-B6): the search's own words as kept (a seeded session's are the chat's last question)
        # mvp90 (app-branch S-B3): `total` counts what was found so far; it is the whole count once nothing is left
        return {"searchId": row["id"], "total": row["total"], "items": items, "more": bool(row["more"]),
                "exact": not row["more"],
                **({"query": row["query"]} if isinstance(row.get("query"), str) and row["query"] else {}),
                **({} if items else {"message": NO_MORE})}

    def _seed(self, h, search, from_chat, from_response=None):
        """A scroll session started from a chat: the cards of the chat's answers, newest answer first, under the
        chat's last question. Only this server's own record of those answers is read, never a turn the app kept.
        `from_response` (mvp111, the outside review of 15 Dec): the one answer the button was pressed under. Then
        only that answer's cards are shown, in its own order, under its own question; an answer that is not one of
        this chat's starts nothing, since showing another answer's cards is the fault this mends."""
        # mvp73: an answer no run made (a line of code's) has no cards and is no question to search by
        answers = [a for a in self.kept.responses(h, from_chat) if a.get("run") is not None]
        if from_response is not None:
            at = next((k for k, a in enumerate(answers) if a.get("id") == from_response), None)
            if at is None:
                return None
            earlier, answers = answers[:at], answers[at:at + 1]
        else:
            earlier = []
        if not answers:
            return None
        items, srcs, have = [], {}, set()
        for a in reversed(answers):
            for s in a.get("cards") or []:
                card, k = media_of(s), card_key(s)
                if not card or not k or k in have or len(items) >= SEED_MOST:
                    continue
                have.add(k)
                iid = f"seed-{search}-{len(items)}"[:120]
                items.append(dict({"id": iid, "url": card["url"], "title": card["title"]},
                                  **({"source": str(s["channel"])[:100]} if s.get("channel") else {})))
                srcs[iid] = card_src(s)
        asks = []
        for a in earlier + answers:                # a follow-up still names its subject by the questions before it
            t = " ".join(str(a.get("ask") or "").split())
            if t and t not in asks:
                asks.append(t)
        # what is searched for when more is asked: the chat's last questions together, so a follow-up ("and the
        # second one?") still names its subject. What the app shows as the search's words is the last one.
        ask = " / ".join(asks[-SEED_ASKS:])[:PROMPT_MAX]
        return {"id": search, "query": (asks[-1] if asks else "")[:PROMPT_MAX], "options": {"includeOutside": False},
                "at": now_iso(), "items": items, "total": len(items), "more": True, "fromChatId": from_chat,
                "server": {"srcs": srcs, "ask": ask, "calls": [], "verdict": None, "earlier": [],
                           "hidden": any(a.get("hidden") for a in answers), "seen": sorted(have)}}

    # ---------- HTTP ----------
    def _handler(self):
        ch = self
        Base = super()._handler()

        class Handler(Base):
            def _app_path(self):
                path = self.path.partition("?")[0]
                return path if path in ROUTES or self._ws_route() is not None else None

            def _ws_route(self):
                path = self.path.partition("?")[0]
                for name, pat in WS_ROUTES:
                    m = pat.match(path)
                    if m:
                        return name, m.groups()
                return None

            def _cors(self, origin):
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Vary", "Origin")
                self.send_header("Access-Control-Allow-Credentials", "true")

            def _app_json(self, code, obj, origin=None):
                body = json.dumps(obj).encode()
                self.send_response(code)
                self.send_header("Content-Type", "application/json")
                self.send_header("Cache-Control", "no-store")
                if origin:
                    self._cors(origin)
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def _app_gate(self):
                """-> (origin, person) for a request this server answers, else None (the refusal is sent)."""
                if not self._host_ok():
                    self._app_json(421, {"error": "host"})
                    return None
                origin = (self.headers.get("Origin") or "").strip().rstrip("/")
                if not origin or origin not in origins():
                    self._app_json(403, {"error": "This page is not allowed to use this server."})
                    return None
                if not on() or str(ch.bind_host) not in ("127.0.0.1", "localhost", "::1"):
                    self._app_json(404, {"error": "not found"}, origin)   # on this computer's own address only
                    return None
                person = ch.app_person()
                if person is None:
                    self._app_json(503, {"error": "This server has no person set for the app (MVP_APP_HANDLE)."},
                                   origin)
                    return None
                return origin, person

            def _app_raw(self, origin, most):
                """The request's body as bytes, or None (the refusal is sent): at most `most` bytes."""
                try:
                    n = int(self.headers.get("Content-Length") or 0)
                except ValueError:
                    n = -1
                if n < 0 or n > most:
                    # mvp85 (app-branch W-B1): the words are shown as they are, so they say the limit
                    self._app_json(413, {"error": f"That is too large. It can be at most {size_words(most)}."}, origin)
                    return None
                return self.rfile.read(n)

            def _app_body(self, origin, most=MAX_BODY):
                if "application/json" not in (self.headers.get("Content-Type") or "").lower():
                    self._app_json(415, {"error": "Send JSON."}, origin)
                    return None
                raw = self._app_raw(origin, most)
                if raw is None:
                    return None
                try:
                    body = json.loads(raw or b"{}")
                except ValueError:
                    body = None
                if not isinstance(body, dict):
                    self._app_json(400, {"error": "Send a JSON object."}, origin)
                    return None
                return body

            def do_OPTIONS(self):
                if self._app_path() is None or not on() or not self._host_ok():
                    return self._json(404, {"error": "not found"})
                origin = (self.headers.get("Origin") or "").strip().rstrip("/")
                if origin not in origins():
                    return self._json(403, {"error": "origin"})
                self.send_response(204)
                self._cors(origin)
                self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
                self.send_header("Access-Control-Allow-Headers", "Content-Type, Accept, Idempotency-Key, X-Board-Base")
                self.send_header("Access-Control-Max-Age", "600")
                self.send_header("Content-Length", "0")
                self.end_headers()

            # ----- mvp62: the workspace, context files and a chat's turns
            def _ws(self, method):
                from ..appstore import context_store as CS
                from ..appstore import service as SV
                from ..appstore import plugins_port as PP
                from .. import sessions as SES
                name, ids = self._ws_route()
                got = self._app_gate()
                if got is None:
                    return
                origin, person = got
                h, kept = person["handle"], ch.kept
                try:
                    if name in TOPICS and method == "GET":
                        return self._topic_events(name, origin, person)
                    if (name, method) == ("snapshot", "GET"):
                        return self._app_json(200, ch.snapshot(h), origin)
                    if (name, method) == ("changes", "POST"):
                        body = self._app_body(origin, SV.CHANGE_BYTES)
                        if body is None:
                            return
                        kept.change(h, body)
                        return self._app_json(200, ch.snapshot(h), origin)
                    if (name, method) == ("turns", "GET"):
                        turns, running = kept.turns(h, ids[0]), kept.running(h, ids[0])
                        if turns is None and not running:
                            return self._app_json(404, {"error": "No turns are kept for that chat."}, origin)
                        # `running`: turns of this chat still being answered (their answers come with a later read)
                        return self._app_json(200, {"turns": turns or [],
                                                    "running": ch.app_progress(h, ids[0], running)}, origin)
                    if (name, method) == ("turns", "DELETE"):
                        kept.turns_delete(h, ids[0])
                        return self._app_json(200, {"ok": True}, origin)
                    if (name, method) == ("turn", "PUT"):
                        raw = self._app_raw(origin, SV.TURN_BYTES) \
                            if "application/json" in (self.headers.get("Content-Type") or "").lower() else b""
                        if raw is None:
                            return
                        try:
                            turn = json.loads(raw or b"null")
                        except ValueError:
                            turn = None
                        kept.turn_put(h, ids[0], ids[1], turn, len(raw))
                        return self._app_json(200, {"ok": True}, origin)
                    if (name, method) == ("boards", "GET"):
                        return self._app_json(200, {"boards": kept.boards(h)}, origin)
                    if (name, method) == ("board", "GET"):
                        got = kept.board_get(h, ids[0])
                        if got is None:
                            return self._app_json(404, {"error": "Nothing is saved for that board."}, origin)
                        return self._app_json(200, {"board": got}, origin)
                    if (name, method) == ("board", "PUT"):
                        raw = self._app_raw(origin, SV.BOARD_BYTES)
                        if raw is None:
                            return
                        try:
                            doc = json.loads(raw or b"null")
                        except ValueError:
                            doc = None
                        # mvp83 (app-branch X-B4): the copy this save was made from, as a field beside the board's
                        # own (not kept) or a header; without it the save is judged by its date alone, as before
                        base = doc.pop("baseUpdatedAt", None) if isinstance(doc, dict) else None
                        if base is None:
                            base = self.headers.get("X-Board-Base")
                        try:
                            kept.board_put(h, ids[0], doc, len(raw),
                                           base=base if isinstance(base, str) and len(base) <= 40 else None)
                        except SV.Refused as e:
                            if getattr(e, "board", None) is None:
                                raise
                            return self._app_json(409, {"error": e.reason, "board": e.board}, origin)
                        return self._app_json(200, {"ok": True}, origin)
                    if (name, method) == ("board", "DELETE"):
                        kept.board_delete(h, ids[0])
                        return self._app_json(200, {"ok": True}, origin)
                    if (name, method) == ("file", "PUT"):
                        raw = self._app_raw(origin, SV.FILE_BYTES)
                        if raw is None:
                            return
                        kept.file_put(h, ids[0], raw, self.headers.get("Content-Type"))
                        return self._app_json(200, {"ok": True}, origin)
                    if (name, method) == ("file", "GET"):
                        got = kept.file_get(h, ids[0])
                        if got is None:
                            return self._app_json(404, {"error": "No such file."}, origin)
                        data, mime = got
                        self.send_response(200)
                        # their own file, handed back as a download: never drawn by this server's address
                        self.send_header("Content-Type", mime)
                        self.send_header("X-Content-Type-Options", "nosniff")
                        self.send_header("Content-Disposition", "attachment")
                        self.send_header("Content-Security-Policy", "sandbox; default-src 'none'")
                        self.send_header("Cache-Control", "no-store")
                        self._cors(origin)
                        self.send_header("Content-Length", str(len(data)))
                        self.end_headers()
                        self.wfile.write(data)
                        return
                    if (name, method) == ("file", "DELETE"):
                        kept.file_delete(h, ids[0])
                        return self._app_json(200, {"ok": True}, origin)
                    if name.startswith("context"):
                        return self._context(name, method, ids, origin, h)
                    if name.startswith("rule") or name == "search":
                        return self._rules(name, method, ids, origin, person)
                    if (name, method) == ("board-agent", "POST"):
                        from .. import boardagents as BA
                        if not BA.on():
                            return self._app_json(404, {"error": "The board's helpers are not on."}, origin)
                        from .. import brainwire as BW
                        body = self._app_body(origin, BA.BYTES_MOST + 8192)
                        if body is None:
                            return
                        try:                              # no lock is held: a model is asked here
                            if not BW.small_may(ch.bot, h):
                                if BW.small_room():
                                    raise BA.Refused("The board's helper is not available for this account.", 403)
                                raise BA.Refused("The board's helper has used all it may for now.", 402)
                            if ids[0] == "route":
                                got = BA.route(ch.bot, person, body, BW.small(ch.bot, "board_route"))
                            else:
                                size = BA.size_of(body.get("reading"))      # as UTF-8, not as escapes
                                got = BA.ask(ch.bot, person, body, BW.small(ch.bot, "board_ask"), size) \
                                    if ids[0] == "ask" else \
                                    BA.propose(ch.bot, person, body, BW.small(ch.bot, "board_change"), size)
                        except BA.Refused as e:
                            return self._app_json(e.status, {"error": e.reason}, origin)
                        return self._app_json(200, got, origin)
                    if (name, method) == ("tracker", "POST"):
                        from .. import tracker as TR
                        body = self._app_body(origin, 4000)
                        if body is None:
                            return
                        return self._app_json(200, TR.answer(ch.bot, person, ids[0], body), origin)
                    if name.startswith(("imports", "history", "plugin")):
                        return self._step6(name, method, ids, origin, person)
                    if (name, method) in (("cancel", "POST"), ("cancel-search", "POST")):
                        got = self._app_body(origin, 2000)
                        if got is None:
                            return
                        ident = ids[0] if ids else None
                        # mvp102: a search inside a scroll session names it in the body ({"sessionId": id}), since
                        # the search's own address carries no id. No body, or none named: a search with no session.
                        if name == "cancel-search" and isinstance(got, dict) and isinstance(got.get("sessionId"), str) \
                                and re.fullmatch(_ID, got["sessionId"]):
                            ident = got["sessionId"]
                        return self._app_json(200, {"cancelled": ch.app_cancel(h, ident)}, origin)
                    if name in ("settings", "usage"):
                        from .. import appsettings as AS
                        try:
                            if (name, method) == ("settings", "GET"):
                                return self._app_json(200, AS.view(ch.bot, person), origin)
                            if (name, method) == ("settings", "PATCH"):
                                body = self._app_body(origin, 60_000)
                                if body is None:
                                    return
                                with ch.bot.lock_for(h):
                                    got = AS.patch(ch.bot, person, body)
                                __import__("mvp.tracker", fromlist=["x"]).forget()   # what a day lists may change
                                return self._app_json(200, got, origin)
                            if (name, method) == ("usage", "GET"):
                                return self._app_json(200, AS.usage(ch.bot, person), origin)
                        except AS.Refused as e:
                            return self._app_json(e.status, {"error": e.reason}, origin)
                except (SV.Refused, CS.Refused, SES.Refused, PP.Refused) as e:
                    return self._app_json(e.status, {"error": e.reason}, origin)
                self._app_json(405, {"error": "That is not something this address does."}, origin)

            # ----- mvp72 (step 6; A-038): imports, estimated sessions and the two sources
            def _step6(self, name, method, ids, origin, person):
                from urllib.parse import parse_qs
                from .. import importjob as IJ
                from .. import sessiondigest as SD
                from .. import sessions as SES
                from ..appstore import plugins_port as PP
                bot, h = ch.bot, person["handle"]
                q = {k: v[0] for k, v in parse_qs(self.path.partition("?")[2]).items()}
                plugins = PP.Plugins(bot)
                if (name, method) == ("imports", "GET"):
                    waiting = len(bot.refresher.waiting(h)) if getattr(bot, "refresher", None) else 0
                    return self._app_json(200, {"imports": IJ.view(bot.store, h), "waiting": waiting}, origin)
                if (name, method) == ("imports", "POST"):
                    # the export itself, as the request's body: streamed to the person's inbox, never held in memory
                    try:
                        length = int(self.headers.get("Content-Length") or 0)
                    except ValueError:
                        length = 0
                    if length <= 0:
                        return self._app_json(400, {"error": "Send the export file as the request's body."}, origin)
                    try:
                        kept_as = ch.upload(h, q.get("name") or "export.zip", self.rfile, length)
                    except ValueError as e:
                        self.close_connection = True      # what was not read is not read as a next request
                        return self._app_json(413 if str(e) == "too large" else 400,
                                              {"error": "A file can be at most " + size_words(
                                                  __import__("mvp.config", fromlist=["x"]).UPLOAD_MAX_MB * 2 ** 20) + "."
                                               if str(e) == "too large" else
                                               "That file could not be taken."}, origin)
                    return self._app_json(202, {"name": kept_as, "imports": IJ.view(bot.store, h)}, origin)
                if (name, method) == ("imports-resume", "POST"):
                    got = bot.refresher.resume(h) if getattr(bot, "refresher", None) else None
                    if got is None:
                        return self._app_json(409, {"error": "There is nothing to pick up: no finished import, "
                                                             "or one is running."}, origin)
                    return self._app_json(202, {"imports": IJ.view(bot.store, h)}, origin)
                if (name, method) == ("imports-consent", "POST"):
                    # mvp83 (app-branch P-B8): the yes that names Google, from the import's card. It is the same
                    # state the consent's own sentence sets (videoask.consent_note); then the stages of their last
                    # import that skipped for want of it run. Only `true` is taken: this route never takes it back.
                    body = self._app_body(origin)
                    if body is None:
                        return
                    if not isinstance(body, dict) or body.get("google") is not True or set(body) != {"google"}:
                        return self._app_json(400, {"error": "Send {\"google\": true} and nothing else."}, origin)
                    if not person.get("consent_version"):
                        return self._app_json(409, {"error": "Agree to how your data is used first."}, origin)
                    bot.store.set_state(f"consent_video:{h}", datetime.now().astimezone().isoformat())
                    last = IJ.view(bot.store, h, 1)
                    skipped = [st["id"] for st in (last[0]["stages"] if last else [])
                               if st["status"] == "skipped" and st.get("note") == IJ.NO_GOOGLE]
                    if skipped and getattr(bot, "refresher", None):
                        bot.refresher.resume(h, only=set(skipped))
                    return self._app_json(202, {"imports": IJ.view(bot.store, h)}, origin)
                if name in ("history-own-accounts", "history-own-account"):
                    from ..appstore import own_port as OWN
                    try:
                        if (name, method) == ("history-own-accounts", "GET"):
                            return self._app_json(200, OWN.listing(bot, person), origin)
                        if (name, method) in (("history-own-accounts", "POST"), ("history-own-account", "PUT")):
                            body = self._app_body(origin, 2000)
                            if body is None:
                                return
                            with bot.lock_for(h):
                                got = OWN.add(bot, person, body) if name == "history-own-accounts" \
                                    else OWN.put(bot, person, ids[0], body)
                            return self._app_json(200, got, origin)
                        if (name, method) == ("history-own-account", "DELETE"):
                            with bot.lock_for(h):
                                return self._app_json(200, OWN.remove(bot, person, ids[0]), origin)
                    except OWN.Refused as e:
                        return self._app_json(e.status, {"error": e.reason}, origin)
                    return self._app_json(405, {"error": "That is not something this address does."}, origin)
                if (name, method) == ("history-sessions", "GET"):
                    got = SES.page(bot, person, q.get("cursor"), q.get("limit"), ch.kept)
                    got["sessions"] = _digest_flags(ch, person, got["sessions"])
                    return self._app_json(200, got, origin)
                if (name, method) == ("history-digest", "GET"):
                    # reading never writes one and never spends (mvp77, A-042 Proposed; off unless MVP_DIGESTS=1)
                    got = SD.kept(person, ids[0], SD.never_of(bot, h), SES_OFF(bot, person)) if SD.on() else None
                    if got is None:
                        return self._app_json(404, {"error": "No digest is written for that session."}, origin)
                    return self._app_json(200, got, origin)
                if (name, method) == ("history-digest", "POST"):
                    if not SD.on():
                        return self._app_json(404, {"error": "No digest is written for that session."}, origin)
                    code, body = ch.digest_ask(person, ids[0])
                    return self._app_json(code, body, origin)
                if (name, method) == ("history-delete", "POST"):
                    # mvp103 (A-054; off unless MVP_HISTORY_DELETE=1): the count first, numbers only; then the delete,
                    # which carries the count the person was shown
                    from .. import historydelete as HD
                    if not HD.on():
                        return self._app_json(404, {"error": "Deleting by date is not switched on."}, origin)
                    body = self._app_body(origin, 2000)
                    if body is None:
                        return
                    try:
                        if ids and ids[0]:
                            return self._app_json(200, HD.count(ch.bot, person, body.get("from"), body.get("to")), origin)
                        with ch.app_lock(person["handle"]):     # never under a turn of theirs still being answered
                            got = HD.delete(ch.bot, person, body.get("from"), body.get("to"), body.get("count"))
                        __import__("mvp.tracker", fromlist=["x"]).forget()
                        return self._app_json(200, got, origin)
                    except HD.Refused as e:
                        return self._app_json(e.status, {"error": e.text}, origin)
                if (name, method) == ("history-digests", "GET"):
                    return self._app_json(200, ch.digest_view(person), origin)
                if (name, method) == ("history-session", "PUT"):
                    body = self._app_body(origin, SESSION_BODY)
                    if body is None:
                        return
                    if SES.live():                      # mvp78 (A-043 Proposed): it runs, ends once, then stays
                        with ch.history_lock(h):     # its own: a search holds session_lock for as long as it runs
                            return self._app_json(200, {"session": SES.put_live(bot.store, ch.kept, h, ids[0], body)},
                                                  origin)
                    return self._app_json(200, {"session": dict(SES.put(bot.store, h, ids[0], body), source="app")},
                                          origin)
                if (name, method) == ("history-session-end", "POST") and SES.live():
                    # the app ends a session itself (A-043, 3 Dec); the stream then says `session.ended`, once
                    with ch.history_lock(h):
                        SES.end_now(bot.store, h, ids[0])
                    return self._app_json(200, {"session": _digest_flags(
                        ch, person, [SES.one(bot, person, ids[0], ch.kept)])[0]}, origin)
                if name in ("history-session", "history-session-chat") and SES.live():
                    if (name, method) == ("history-session", "DELETE"):
                        SES.delete(bot.store, h, ids[0])
                        return self._app_json(200, {"ok": True}, origin)
                    if (name, method) == ("history-session-chat", "PUT"):
                        SES.tie(bot.store, ch.kept, person, ids[0], ids[1])
                        return self._app_json(200, {"session": _digest_flags(ch, person, [SES.one(bot, person, ids[0], ch.kept)])[0]}, origin)
                    if (name, method) == ("history-session-chat", "DELETE"):
                        SES.untie(bot.store, person, ids[0], ids[1])
                        return self._app_json(200, {"session": _digest_flags(ch, person, [SES.one(bot, person, ids[0], ch.kept)])[0]}, origin)
                if (name, method) == ("plugins", "GET"):
                    return self._app_json(200, {"plugins": plugins.list(person)}, origin)
                if (name, method) == ("plugins-catalog", "GET"):
                    return self._app_json(200, plugins.catalog(), origin)
                if (name, method) == ("plugin", "GET"):
                    return self._app_json(200, {"detail": plugins.detail(person, ids[0])}, origin)
                if (name, method) == ("plugin", "PATCH"):
                    body = self._app_body(origin, 2000)
                    if body is None:
                        return
                    return self._app_json(200, {"plugin": plugins.enable(person, ids[0], body)}, origin)
                if (name, method) == ("plugin-history", "PATCH"):
                    body = self._app_body(origin, 2000)
                    if body is None:
                        return
                    with ch.app_lock(person["handle"]):     # never under a turn of theirs still being answered
                        with ch.bot.lock_for(person["handle"]):
                            return self._app_json(200, {"detail": plugins.set_history(person, ids[0], body)},
                                                  origin)
                if (name, method) == ("plugin-install", "POST"):
                    return self._app_json(200, {"plugin": plugins.install(person, ids[0])}, origin)
                if (name, method) == ("plugin-install", "DELETE"):
                    plugins.refuse(ids[0], "uninstall")
                if (name, method) == ("plugin-connect", "POST"):
                    plugins.refuse(ids[0], "connect")
                if (name, method) == ("plugin-connection", "DELETE"):
                    plugins.refuse(ids[0], "disconnect")
                if (name, method) == ("plugin-permissions", "PATCH"):
                    plugins.refuse(ids[0], "permissions")
                self._app_json(405, {"error": "That is not something this address does."}, origin)

            # ----- mvp69 (step 5): the Rules page and the search, in the app's own shapes
            def _rules(self, name, method, ids, origin, person):
                from urllib.parse import parse_qs
                from ..appstore import rules_port as RP
                rules = ch.rules
                q = {k: v[0] for k, v in parse_qs(self.path.partition("?")[2]).items()}
                if (name, method) == ("rules", "GET"):
                    return self._app_json(200, {"rules": rules.list(person)}, origin)
                if (name, method) == ("rule-templates", "GET"):
                    return self._app_json(200, {"templates": RP.templates(person)}, origin)   # mvp83 (R-B6)
                if (name, method) == ("rules", "POST"):
                    body = self._app_body(origin, RULE_BODY)
                    if body is None:
                        return
                    with ch.app_lock(person["handle"]):     # one paid request of theirs at a time
                        return self._app_json(200, {"rule": rules.create(person, body)}, origin)
                if (name, method) == ("rule", "PATCH"):
                    body = self._app_body(origin, RULE_BODY)
                    if body is None:
                        return
                    with ch.app_lock(person["handle"]):     # never under a turn of theirs still being answered
                        return self._app_json(200, {"rule": rules.change(person, ids[0], body)}, origin)
                if (name, method) == ("rule-seen", "POST"):
                    rules.seen(person, ids[0])
                    return self._app_json(200, {"ok": True}, origin)
                if (name, method) == ("rule-runs", "GET"):
                    return self._app_json(200, rules.runs(person, ids[0], q.get("cursor"), q.get("limit")), origin)
                if (name, method) == ("rule-run-seen", "POST"):
                    rules.run_seen(person, ids[0], ids[1])
                    return self._app_json(200, {"ok": True}, origin)
                if (name, method) == ("rule-run", "POST"):
                    # A-044: it runs now; answered once the run is over. The app sends no body: the key that
                    # makes a second send harmless is its Idempotency-Key header
                    key = self.headers.get("Idempotency-Key")
                    with ch.app_lock(person["handle"]):     # never under a turn of theirs still being answered
                        return self._app_json(200, rules.run_now(person, ids[0], key), origin)
                if (name, method) == ("rule", "DELETE"):
                    with ch.app_lock(person["handle"]):
                        rules.remove(person, ids[0])        # mvp86: a task goes; a rule is ended in a chat
                    return self._app_json(200, {"ok": True}, origin)
                if (name, method) == ("rule-run-answer", "POST") and rules.tasks.has(person["handle"], ids[0]):
                    # mvp89 (A-045 stage 2): a task's run that asked before one action
                    body = self._app_body(origin, 2000)
                    if body is None:
                        return
                    with ch.app_lock(person["handle"]):     # one answer at a time: two presses send one email
                        return self._app_json(200, rules.tasks.answer(person, ids[0], ids[1], body.get("requestId"),
                                                                      body.get("answer")), origin)
                if (name, method) in (("rule-run-answer", "POST"), ("rule-allowed", "DELETE")):
                    # no rule's run waits for an answer, and no action is "always allowed" from the page
                    return self._app_json(404, {"error": "There is nothing like that to answer."}, origin)
                if (name, method) == ("search", "GET"):
                    hits = rules.search(person, q.get("q"), q.get("kind") if q.get("kind") in SEARCH_KINDS else None,
                                        q.get("limit"))
                    return self._app_json(200, {"hits": hits}, origin)
                self._app_json(405, {"error": "That is not something this address does."}, origin)

            # ----- mvp64: the personal context, in the app's own shapes
            def _context(self, name, method, ids, origin, h):
                from urllib.parse import parse_qs
                ctx = ch.kept.context
                if (name, method) == ("context", "GET"):
                    return self._app_json(200, ctx.snapshot(h), origin)
                if (name, method) == ("context-changes", "POST"):
                    body = self._app_body(origin, CONTEXT_CHANGE_BYTES)
                    if body is None:
                        return
                    return self._app_json(200, ctx.change(h, body), origin)
                if (name, method) == ("context-tidy", "POST"):
                    from .. import brainwire as BW
                    from .. import memorytidy as MT
                    if not MT.on():
                        return self._app_json(404, {"error": "Tidying a project's memory is not on."}, origin)
                    body = self._app_body(origin, 2000)
                    if body is None:
                        return
                    pid = body.get("projectId") if isinstance(body, dict) else None
                    if not isinstance(pid, str) or set(body) != {"projectId"} or \
                            not any(p["id"] == pid for p in ch.kept.snapshot(h)["projects"]):
                        return self._app_json(400, {"error": "Send {\"projectId\": \"…\"} of a project of yours."},
                                              origin)
                    try:                              # no lock is held: a model is asked here
                        if not BW.small_may(ch.bot, h):
                            if BW.small_room():
                                raise MT.Refused("Tidying is not available for this account.", 403)
                            raise MT.Refused("Tidying has used all it may for now.", 402)
                        got = MT.tidy(ch.bot, ctx, ch.bot.store.person(h), pid, BW.small(ch.bot, "memory_tidy"))
                    except MT.Refused as e:
                        return self._app_json(e.status, {"error": e.reason}, origin)
                    return self._app_json(200, got, origin)
                if (name, method) == ("context-history", "GET"):
                    q = parse_qs(self.path.partition("?")[2])
                    try:
                        limit = int((q.get("limit") or ["50"])[0])
                    except ValueError:
                        limit = 50
                    return self._app_json(200, ctx.history(h, limit, chat_id_of((q.get("before") or [None])[0])),
                                          origin)
                if (name, method) == ("context-backups", "GET"):
                    return self._app_json(200, {"backups": ctx.backups(h)}, origin)
                if (name, method) == ("context-restore", "POST"):
                    return self._app_json(200, ctx.restore(h, ids[0]), origin)
                if (name, method) == ("context-events", "GET"):
                    return self._context_events(origin, h)
                self._app_json(405, {"error": "That is not something this address does."}, origin)

            def _context_events(self, origin, h):
                """The snapshot again, as a server-sent event, whenever it changes (a chat wrote a line)."""
                ctx = ch.kept.context
                with ch.lock:
                    if ch.app_streams >= EVENTS_MOST:
                        return self._app_json(503, {"error": "Too many pages are listening."}, origin)
                    ch.app_streams += 1
                try:
                    self.send_response(200)
                    self.send_header("Content-Type", "text/event-stream")
                    self.send_header("Cache-Control", "no-store")
                    self.send_header("X-Accel-Buffering", "no")
                    self.send_header("Connection", "close")
                    self.close_connection = True
                    self._cors(origin)
                    self.end_headers()
                    seen = ctx.version(h)
                    # the context as it is now, so nothing written between the page's read and this is missed
                    self.wfile.write(b": listening\n\ndata: " + json.dumps(ctx.peek(h)).encode() + b"\n\n")
                    self.wfile.flush()
                    while not ch.stopping:
                        now = ctx.wait(h, seen, EVENTS_BEAT_S)
                        if now == seen:
                            self.wfile.write(b": still here\n\n")
                        else:
                            seen = now
                            self.wfile.write(b"data: " + json.dumps(ctx.peek(h)).encode() + b"\n\n")
                        self.wfile.flush()
                except OSError:
                    pass                       # the page left
                finally:
                    with ch.lock:
                        ch.app_streams -= 1

            def _topic_events(self, name, origin, person):
                """mvp75: one store's changes as server-sent events. The stream looks at the store's state every
                EVENTS_POLL_S and sends what differs, so a change made anywhere (a chat, a rule's run, an import's
                stage, the test page) is told without a hook at each place that writes."""
                state_of, events_of, first = TOPICS[name]
                with ch.lock:
                    if ch.app_streams >= EVENTS_MOST:
                        return self._app_json(503, {"error": "Too many pages are listening."}, origin)
                    ch.app_streams += 1
                try:
                    self.send_response(200)
                    self.send_header("Content-Type", "text/event-stream")
                    self.send_header("Cache-Control", "no-store")
                    self.send_header("X-Accel-Buffering", "no")
                    self.send_header("Connection", "close")
                    self.close_connection = True
                    self._cors(origin)
                    self.end_headers()
                    seen = state_of(ch, person)
                    self.wfile.write(b": listening\n\n")
                    for ev in (first(ch, person) if first else []):
                        self.wfile.write(b"data: " + json.dumps(ev, ensure_ascii=False).encode() + b"\n\n")
                    self.wfile.flush()
                    last = time.monotonic()
                    while not ch.stopping:
                        time.sleep(EVENTS_POLL_S)
                        try:
                            now = state_of(ch, person)
                        except Exception:  # noqa: BLE001 - a store busy for a moment: looked at again next time
                            continue
                        if now != seen:
                            for ev in events_of(ch, person, seen, now):
                                self.wfile.write(b"data: " + json.dumps(ev, ensure_ascii=False).encode() + b"\n\n")
                            seen, last = now, time.monotonic()
                            self.wfile.flush()
                        elif time.monotonic() - last >= EVENTS_BEAT_S:
                            self.wfile.write(b": still here\n\n")
                            self.wfile.flush()
                            last = time.monotonic()
                except OSError:
                    pass                       # the page left
                finally:
                    with ch.lock:
                        ch.app_streams -= 1

            def do_PUT(self):
                if self._ws_route() is None:
                    return self._json(404, {"error": "not found"})
                self._ws("PUT")

            def do_DELETE(self):
                if self._ws_route() is None:
                    return self._json(404, {"error": "not found"})
                self._ws("DELETE")

            def do_PATCH(self):
                if self._ws_route() is None:
                    return self._json(404, {"error": "not found"})
                self._ws("PATCH")

            def do_GET(self):
                if self._ws_route() is not None:
                    return self._ws("GET")
                if self._app_path() not in ("/app/status", "/app/feed-search"):
                    return super().do_GET()
                got = self._app_gate()
                if got is None:
                    return
                origin, person = got
                if self._app_path() == "/app/feed-search":
                    # mvp63: a kept scroll session: each of its searches with the links it showed, oldest first
                    from urllib.parse import parse_qs
                    session = chat_id_of((parse_qs(self.path.partition("?")[2]).get("sessionId") or [None])[0])
                    h = person["handle"]
                    found, running = (ch.kept.searches(h, session), ch.kept.searching(h, session)) if session else ([], [])
                    if not found and not running:
                        return self._app_json(404, {"error": "No searches are kept for that session."}, origin)
                    return self._app_json(200, {"sessionId": session, "searches": found,
                                                "running": ch.app_progress(h, session, running)}, origin)
                from .. import config
                from .. import sessiondigest as SD
                self._app_json(200, {"ready": bool(ch.ready), "chat_core": bool(config.brain_on(person["handle"])),
                                     "serves": ["chat", "feedback", "feed-search", "suggestion-feedback",
                                                "workspace", "context-files", "chat-turns", "scroll-sessions",
                                                "personal-context", "rules", "search", "imports", "history",
                                                "plugins", "boards", "events", "tracker", "settings", "usage"]
                                     + (["digests"] if SD.on() else [])
                                     + (["sessions-live"] if __import__("mvp.sessions", fromlist=["x"]).live() else [])
                                     + (["board-agents"] if __import__("mvp.boardagents", fromlist=["x"]).on()
                                        else []),
                                     # mvp64: where the request in hand stands, for a search sent with no session id
                                     "now": ch.app_in_hand(person["handle"]),
                                     # C-B2: the models and efforts the pickers may offer
                                     "pickers": __import__("mvp.appsettings", fromlist=["x"]).models()}, origin)

            def do_POST(self):
                if self._ws_route() is not None:
                    return self._ws("POST")
                path = self._app_path()
                if path is None or path == "/app/status":
                    return super().do_POST()
                got = self._app_gate()
                if got is None:
                    return
                origin, person = got
                body = self._app_body(origin, CHAT_BODY if path == "/app/chat" else MAX_BODY)
                if body is None:
                    return
                if not ch.ready:
                    return self._app_json(503, {"error": "The server is still starting. Try again in a moment."}, origin)
                if path == "/app/chat":
                    return self._chat(origin, person, body)
                if path == "/app/feed-search":
                    return self._feed(origin, person, body)
                if path == "/app/feedback":
                    ok = ch.app_rate_answer(person, body.get("responseId"), body.get("rating"))
                else:
                    ok = ch.app_rate_card(person, body.get("itemId"), body.get("feedback"))
                if not ok:
                    return self._app_json(404, {"error": "That answer is not one this server can rate."}, origin)
                self._app_json(200, {"ok": True}, origin)

            # ----- a chat turn, as server-sent events
            def _chat(self, origin, person, body):
                prompt = body.get("prompt")
                if not isinstance(prompt, str) or not prompt.strip():
                    return self._app_json(400, {"error": "There is no message."}, origin)
                prompt = prompt.strip()
                if len(prompt) > CHAT_PROMPT_MAX:
                    return self._app_json(413, {"error": f"That message is too long. {CHAT_PROMPT_MAX:,} characters "
                                                         "is the most one message can be."}, origin)
                chat = chat_id_of(body.get("chatId"))
                new = chat is None
                if new:
                    chat = "c_" + secrets.token_urlsafe(9).replace("-", "a").replace("_", "b")
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream")
                self.send_header("Cache-Control", "no-store")
                self.send_header("X-Accel-Buffering", "no")
                # the stream has no length: it ends when this connection closes, so that is said and done here
                self.send_header("Connection", "close")
                self.close_connection = True
                self._cors(origin)
                self.end_headers()
                from ..appstore import blocks as BL
                alive = [True]
                t0 = time.monotonic()
                last = [t0]
                h = person["handle"]
                at = datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
                # the answer as the app would draw it, built here too: kept by this server if the app has left
                drawn = [[]]
                key = ch.kept.turn_open(h, chat, prompt, at)

                def draw(ev):
                    drawn[0] = BL.apply(drawn[0], ev, time.time() * 1000)

                def send(ev):
                    if not alive[0]:
                        return
                    try:
                        self.wfile.write(b"data: " + json.dumps(ev, ensure_ascii=False).encode() + b"\n\n")
                        self.wfile.flush()
                        last[0] = time.monotonic()
                    except OSError:
                        alive[0] = False   # they closed the page or left the chat: the turn still ends and is kept

                def emit(ev):
                    draw(ev)
                    send(ev)

                emit({"type": "chat", "chatId": chat, **({"title": " ".join(prompt.split())[:60]} if new else {})})
                emit({"type": "status", "id": "run", "label": "Thinking"})
                shown = []

                def tick(steps):
                    for k in range(len(shown), len(steps)):
                        if shown:
                            emit({"type": "status", "id": f"s{len(shown)}", "label": shown[-1], "done": True})
                        shown.append(steps[k])
                        emit({"type": "status", "id": f"s{len(shown)}", "label": steps[k]})
                    if alive[0] and time.monotonic() - last[0] > PING_S:
                        try:
                            self.wfile.write(b": ping\n\n")
                            self.wfile.flush()
                            last[0] = time.monotonic()
                        except OSError:
                            alive[0] = False
                waiting = ch.rule_waiting(h)
                try:
                    # mvp82 (C-B11): their own setting makes a chat turn answer with links only (A-024)
                    links_only = __import__("mvp.appsettings", fromlist=["x"]).get(ch.bot.store, h, "linksOnly")
                    # mvp114 (A-062, Proposed): a small model reads the message beside the turn; a yes from it
                    # puts an "Allow web search" card under the answer. Never asked where they already allowed it
                    web_need = __import__("mvp.brain.webneed", fromlist=["x"]).Asked(
                        ch.bot, h, prompt, links_only=bool(links_only))
                    got = ch.app_turn(person, prompt, chat, links=bool(links_only), tick=tick,
                                      options=body.get("options"))
                except Exception as e:  # noqa: BLE001 - the type only: a message can hold anything
                    ch.kept.turn_close(h, key)
                    emit({"type": "error", "message": "Something went wrong on the server (" + type(e).__name__ + ")."})
                    return
                if shown:
                    emit({"type": "status", "id": f"s{len(shown)}", "label": shown[-1], "done": True})
                if got is None or not got["rows"]:
                    ch.kept.turn_close(h, key)
                    stopped = got is not None and got.get("stopped")
                    emit({"type": "error", "message": "Stopped." if stopped else
                          "No answer came back in time. Try again."})
                    return
                events, _meta = answer_events(got["rows"])
                tail, rid, response = [], None, None
                if got["run_id"] is not None:
                    rid = f"r{got['run_id']}"
                    # kept, so a rating still finds its answer after a restart or a change of chat
                    cards = [card_src(x) for x in (_meta or {}).get("sources") or []
                             if isinstance(x, dict) and x.get("kind") in ("item", "web") and media_of(x)]
                    response = (rid, got["run_id"], bool((_meta or {}).get("unlocked")), prompt, cards)
                else:
                    # mvp73 (A-039): a line of code's (setup, a command, a cap's line) has an id too, so it can be
                    # rated: the rating is kept beside the id and reaches no record of the chat core
                    rid = "n" + secrets.token_hex(8)
                    response = (rid, None, False, "", [])   # no words kept: nothing searches by them
                tail.append({"type": "response", "id": rid})
                tail += events
                # mvp83 (app-branch C-B6): what the answer changed in their context, and a rule this turn left
                # waiting for its YES, after the answer's blocks; both are kept with the turn
                notes = context_notes((_meta or {}).get("context_changes"))
                confirm = ch.rule_confirm(person, chat, waiting, got["rows"])
                # A-058 (Proposed): a task the answer offers, as a draft the app opens in its editor. Only where
                # the app can make a task, and never beside a rule that already waits for a yes
                offer = (_meta or {}).get("suggest") if ch.rules is not None and ch.tasks_on() and not confirm else None
                # A-062: only under an answer of the model's, and never beside a rule that waits for a yes
                web_offer = web_need.offer() if got["run_id"] is not None and not confirm else None
                tail.append({"type": "status", "id": "run", "label": "Finished", "done": True,
                             "seconds": round(time.monotonic() - t0)})
                for ev in tail:
                    draw(ev)
                # Kept before it is sent: the app's own copy of the turn, when it comes, takes this one's place.
                # Whether the app is still there is not read from the socket (a write to a closed one can succeed).
                turn = {"id": "srv_" + secrets.token_hex(12), "prompt": prompt,
                        "blocks": BL.settle(drawn[0], time.time() * 1000), "status": "done", "at": at,
                        "responseId": rid, **({"notes": notes} if notes else {}),
                        **({"confirm": confirm} if confirm else {}), **({"offer": offer} if offer else {}),
                        **({"webOffer": web_offer} if web_offer else {})}
                ch.kept.turn_close(h, key, turn, response)
                for ev in tail:
                    send(ev)
                if notes:
                    send({"type": "context", "changes": notes})
                if confirm:
                    send({"type": "rule.confirm", "rule": confirm})
                if offer:
                    send({"type": "task.offer", "offer": offer})
                if web_offer:
                    send({"type": "web.offer", "offer": web_offer})
                send({"type": "done"})

            # ----- a self-feed search: the links-only mode's cards
            def _feed(self, origin, person, body):
                query = body.get("query")
                session = chat_id_of(body.get("sessionId"))
                if session is not None:
                    # mvp63: a search of a kept scroll session (the session's id is its chat record's)
                    opts = body.get("options") if isinstance(body.get("options"), dict) else {}
                    search = chat_id_of(body.get("searchId")) or "q_" + secrets.token_hex(8)
                    try:
                        code, out = ch.app_session_search(
                            person, session, search, query.strip()[:PROMPT_MAX] if isinstance(query, str) else "",
                            None if opts.get("includeOutside") is True else False, more=body.get("more") is True,
                            from_chat=chat_id_of(body.get("fromChatId")),
                            from_response=body.get("fromResponseId") if isinstance(body.get("fromResponseId"), str)
                            and 0 < len(body["fromResponseId"]) <= 120 else None,
                            exclude=body.get("exclude") if isinstance(body.get("exclude"), list) else ())
                    except Exception as e:  # noqa: BLE001
                        return self._app_json(500, {"error": "The search failed (" + type(e).__name__ + ")."}, origin)
                    return self._app_json(code, out, origin)
                if not isinstance(query, str) or not query.strip():
                    return self._app_json(400, {"error": "There is nothing to search for."}, origin)
                opts = body.get("options") if isinstance(body.get("options"), dict) else {}
                exclude = body.get("exclude") if isinstance(body.get("exclude"), list) else []
                # mvp73: links the app says are on screen are left out before the search's limit, where an
                # earlier search of this kind showed them; the rest are left out of the answer below
                skip = ch.feed_skip(person["handle"], exclude)
                try:
                    got = ch.app_search(person, query.strip()[:PROMPT_MAX],
                                        outside=None if opts.get("includeOutside") is True else False,
                                        page={"skip": skip} if skip else None)
                except Exception as e:  # noqa: BLE001
                    return self._app_json(500, {"error": "The search failed (" + type(e).__name__ + ")."}, origin)
                if got is None:
                    return self._app_json(503, {"error": ch._why_no_search()}, origin)
                items, row = feed_items(got["rows"], exclude)
                ch.feed_saw(person["handle"], row)
                self._app_json(200, {"total": len(items), "items": items,
                                     **({} if items else {"message": NO_MORE})}, origin)

        return Handler
