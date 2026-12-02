"""PROTOTYPE ONLY - mvp61 (A-028, Proposed): the web channel, also answering the app's draft endpoints.

The app (`app/` on the branch `claude/adoring-mendel-0juis3`) reads each of its stores from a URL of its own
(`app/src/backend.ts`). This serves four of them from the chat core, in the shapes that branch's `app/README.md`
gives under "Chat backend" and "Self-feed results":

    POST /app/chat                  a ChatRequest; the answer as server-sent ResponseEvents       VITE_CHAT_URL
    POST /app/feedback              a FeedbackRequest: a rating of an answer (good, bad, taken back) VITE_FEEDBACK_URL
    POST /app/feed-search           a self-feed search; {"total", "items"}                        VITE_FEED_SEARCH_URL
    POST /app/suggestion-feedback   a rating of one self-feed card                    VITE_SUGGESTION_FEEDBACK_URL
    GET  /app/status                which person this server answers for, and what it serves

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
  the rating's `prompt` and `response`, a card's `url` and `query`, the `model`, `effort` and `permission`.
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
import threading
import time

from .web import WebChannel

ORIGINS_DEFAULT = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173"
MAX_BODY = 200_000            # a ChatRequest carries the chat's earlier turns (not used here, but sent)
PROMPT_MAX = 2000
TURN_WAIT_S = 240.0           # the longest one request waits for its turn's answer
QUEUE_WAIT_S = 120.0          # the longest it waits for an earlier turn of the same person
PING_S = 10.0
POLL_S = 0.1
RESPONSES_MAX = 500           # the answers a rating can still name (this process only)
FEED_CHAT = "feed"            # the conversation state of self-feed searches (never a chat's)
CHAT_ID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
ROUTES = ("/app/chat", "/app/feedback", "/app/feed-search", "/app/suggestion-feedback", "/app/status")


def on():
    return os.environ.get("MVP_APP_API", "").strip() == "1"


def origins():
    return {x.strip().rstrip("/") for x in (os.environ.get("MVP_APP_ORIGINS") or ORIGINS_DEFAULT).split(",")
            if x.strip()}


def chat_id_of(value):
    """The app makes chat ids; one of another shape is not used as a key."""
    return value if isinstance(value, str) and CHAT_ID.match(value) else None


# ---------------------------------------------------------------- the answer, as the app's events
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
    return {"kind": "personal", "title": what[:200] or "Your history"}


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
                out.append({"type": "cite", "citations": [{"sources": [c]} for c in cites[:8]]})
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


class AppChannel(WebChannel):
    """WebChannel, plus the app's routes under /app/. The test page still works beside it."""
    join_seconds = 0.05   # one request of the app is one message: nothing to join it with

    def __init__(self, *a, **kw):
        self.app_locks = {}
        self.app_busy = set()      # people with a request of the app in hand: the page's own messages are refused
        self.responses = {}        # response id -> the run it names (this process only)
        super().__init__(*a, **kw)

    # ---------- who ----------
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
        return super().post_message(handle, text)

    def _idle(self, h, seconds):
        end = time.monotonic() + seconds
        while time.monotonic() < end:
            with self.lock:
                if not self.busy.get(h, 0):
                    return True
            time.sleep(POLL_S)
        return False

    # ---------- one turn for the app ----------
    def app_search(self, person, text, outside=None):
        """One self-feed search: the links-only mode of the chat core, asked directly. The words of a search box never
        reach the handler, so none of them is read as a command ("stop", "delete my data", a yes to something open).
        -> {"rows": this server's thread rows of the answer} or None (the chat core did not take it, or was busy)."""
        from .. import brainwire as BW
        h = person["handle"]
        with self.app_lock(h):
            if not self._idle(h, QUEUE_WAIT_S):
                return None
            self.app_busy.add(h)
            try:
                with self.bot.lock_for(h):
                    now = self.bot.clock()
                    who = self.bot.store.person(h)
                    if not who or who["paused"]:
                        return None
                    BW.chat_scope(self.bot, h, FEED_CHAT, fresh=True)
                    BW.turn_scope(self.bot, h, {"links": True, "outside": outside})
                    tl = self.bot._tl   # what the handler sets for a message it takes (handler.on_message)
                    tl.received, tl.sens_said, tl.norm_of = None, False, None
                    tl.msg_t0, tl.brain_tried, tl.brain_last = time.monotonic(), False, None
                    n = next(self._ids)
                    with self.lock:   # their words, on this server's own thread: a card's rating reads them from here
                        mark = len(self.threads.setdefault(h, []))
                        self.threads[h].append({"id": n, "ref": f"web-{self.stamp}-{n}", "dir": "in", "text": text,
                                                "at": now.isoformat(), "reaction": None})
                    ref = BW.try_turn(self.bot, dict(who), text, now, "APP", "ask")
                with self.lock:
                    self.steps.pop(h, None)
                    rows = [dict(m) for m in self.threads.get(h, [])[mark + 1:] if m.get("dir") == "out"]
                return {"rows": rows} if ref is not None else None
            finally:
                BW.turn_scope(self.bot, h, None)
                self.app_busy.discard(h)

    def app_turn(self, person, text, chat, links=None, outside=None, fresh=False, tick=None):
        """Runs one message of the app through the handler and returns this server's thread rows of its answer
        (None when the person's earlier turn never ended). `chat`: the conversation state it runs in; `links`:
        the links-only mode for this turn; `outside` False: no search outside their history in this turn;
        `tick(steps)`: called while it runs with the step lines so far."""
        from .. import brainwire as BW
        h = person["handle"]
        with self.app_lock(h):
            if not self._idle(h, QUEUE_WAIT_S):
                return None
            self.app_busy.add(h)
            try:
                with self.bot.lock_for(h):
                    BW.chat_scope(self.bot, h, chat, fresh=fresh)
                    BW.turn_scope(self.bot, h, {"links": links, "outside": outside})
                    before = BW.last_run(self.bot, h)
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
                return {"rows": rows, "run_id": run if run != before else None}
            finally:
                BW.turn_scope(self.bot, h, None)
                self.app_busy.discard(h)

    def app_rate_answer(self, person, response_id, rating):
        from .. import brainwire as BW
        kind = {"good": "up", "bad": "down", None: None}.get(rating, "?")
        got = self.responses.get(response_id) if isinstance(response_id, str) else None
        if kind == "?" or got is None:
            return False
        with self.bot.lock_for(person["handle"]):
            # `hidden`, `ask`: kept beside the run when the answer went out (its chat may no longer be the one in hand)
            return bool(BW.answer_feedback(self.bot, person, got["run"], kind, self.clock(),
                                           hidden=got["hidden"], ask=got["ask"]))

    def app_rate_card(self, person, item_id, rating):
        kind = {"good": "up", "bad": "down", None: "none"}.get(rating, "?")   # "none": the thumb is taken back
        ref, _, n = str(item_id or "").rpartition(".")
        if kind == "?" or not ref or not n.isdigit():
            return False
        return self.post_feedback(person["handle"], ref, int(n), kind)

    # ---------- HTTP ----------
    def _handler(self):
        ch = self
        Base = super()._handler()

        class Handler(Base):
            def _app_path(self):
                path = self.path.partition("?")[0]
                return path if path in ROUTES else None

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

            def _app_body(self, origin):
                if "application/json" not in (self.headers.get("Content-Type") or "").lower():
                    self._app_json(415, {"error": "Send JSON."}, origin)
                    return None
                try:
                    n = int(self.headers.get("Content-Length") or 0)
                except ValueError:
                    n = -1
                if n < 0 or n > MAX_BODY:
                    self._app_json(413, {"error": "That is too long."}, origin)
                    return None
                try:
                    body = json.loads(self.rfile.read(n) or b"{}")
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
                self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
                self.send_header("Access-Control-Allow-Headers", "Content-Type, Accept, Idempotency-Key")
                self.send_header("Access-Control-Max-Age", "600")
                self.send_header("Content-Length", "0")
                self.end_headers()

            def do_GET(self):
                if self._app_path() != "/app/status":
                    return super().do_GET()
                got = self._app_gate()
                if got is None:
                    return
                origin, person = got
                from .. import config
                self._app_json(200, {"ready": bool(ch.ready), "chat_core": bool(config.brain_on(person["handle"])),
                                     "serves": ["chat", "feedback", "feed-search", "suggestion-feedback"]}, origin)

            def do_POST(self):
                path = self._app_path()
                if path is None or path == "/app/status":
                    return super().do_POST()
                got = self._app_gate()
                if got is None:
                    return
                origin, person = got
                body = self._app_body(origin)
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
                prompt = prompt.strip()[:PROMPT_MAX]
                chat = chat_id_of(body.get("chatId"))
                new = chat is None
                if new:
                    import secrets
                    chat = "c_" + secrets.token_urlsafe(9).replace("-", "a").replace("_", "b")
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream")
                self.send_header("Cache-Control", "no-store")
                self.send_header("X-Accel-Buffering", "no")
                self._cors(origin)
                self.end_headers()
                alive = [True]
                t0 = time.monotonic()
                last = [t0]

                def emit(ev):
                    if not alive[0]:
                        return
                    try:
                        self.wfile.write(b"data: " + json.dumps(ev, ensure_ascii=False).encode() + b"\n\n")
                        self.wfile.flush()
                        last[0] = time.monotonic()
                    except OSError:
                        alive[0] = False   # they closed the page: the turn still ends and is kept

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
                try:
                    got = ch.app_turn(person, prompt, chat, links=False, tick=tick)
                except Exception as e:  # noqa: BLE001 - the type only: a message can hold anything
                    emit({"type": "error", "message": "Something went wrong on the server (" + type(e).__name__ + ")."})
                    return
                if shown:
                    emit({"type": "status", "id": f"s{len(shown)}", "label": shown[-1], "done": True})
                if got is None or not got["rows"]:
                    emit({"type": "error", "message": "No answer came back in time. Try again."})
                    return
                events, _meta = answer_events(got["rows"])
                if got["run_id"] is not None:
                    rid = f"r{got['run_id']}"
                    ch.responses[rid] = {"run": got["run_id"], "hidden": bool((_meta or {}).get("unlocked")),
                                         "ask": prompt}
                    while len(ch.responses) > RESPONSES_MAX:
                        ch.responses.pop(next(iter(ch.responses)))
                    emit({"type": "response", "id": rid})
                for ev in events:
                    emit(ev)
                emit({"type": "status", "id": "run", "label": "Finished", "done": True,
                      "seconds": round(time.monotonic() - t0)})
                emit({"type": "done"})

            # ----- a self-feed search: the links-only mode's cards
            def _feed(self, origin, person, body):
                query = body.get("query")
                if not isinstance(query, str) or not query.strip():
                    return self._app_json(400, {"error": "There is nothing to search for."}, origin)
                opts = body.get("options") if isinstance(body.get("options"), dict) else {}
                try:
                    got = ch.app_search(person, query.strip()[:PROMPT_MAX],
                                        outside=None if opts.get("includeOutside") is True else False)
                except Exception as e:  # noqa: BLE001
                    return self._app_json(500, {"error": "The search failed (" + type(e).__name__ + ")."}, origin)
                if got is None:
                    return self._app_json(503, {"error": "The search could not run just now. Try again."}, origin)
                exclude = body.get("exclude") if isinstance(body.get("exclude"), list) else []
                items, _row = feed_items(got["rows"], exclude)
                self._app_json(200, {"total": len(items), "items": items}, origin)

        return Handler
