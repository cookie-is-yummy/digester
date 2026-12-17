"""PROTOTYPE ONLY - a local chat page for testing without a phone (BRIEF-10 section 9, DESIGN.md section 7).

    python -m mvp.bot --channel web      then open http://127.0.0.1:8765

The page is a message thread with the bot: type as any person in people.json, tap 👍 or 👎 on a reply (a tapback),
and move the bot's clock forward to make a timed or repeating rule fire now instead of waiting for Friday. It runs the
same handler, executor and scheduler as the iMessage channels; only the transport differs. Nothing is sent to a phone.

It keeps its own store (MVP_HOME/webtest.sqlite), so moving the clock never touches rules that real testers have.
Beside the thread: the person's rules, their To-dos (open and done, by list), their Outbox (emails and calendar files
that were written; click one to read it), and an upload box that puts an export file in the person's inbox (refresh.py)
with their last imports. "Start over" clears the rules, thread, to-dos and outbox for that person.
The server listens on this machine only, and every call needs a token that is built into the page when it is served,
so another site open in the browser cannot drive the bot or read the thread.
"""
import hmac
import itertools
import json
import os
import queue
import re
import secrets
import threading
import time
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from zoneinfo import ZoneInfo

from .base import Channel, Inbound, run_stamp

PAGE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web_page.html")
CHAT_PAGE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "chat_page.html")   # mvp39: the chat view
IG_POST = re.compile(r"^https://www\.instagram\.com/(p|reel|tv)/([A-Za-z0-9_-]+)/")


def instagram_permalink(url):
    """The post's plain permalink for Instagram's embed ('https://www.instagram.com/reel/CODE/'), or None."""
    m = IG_POST.match(url or "")
    return f"https://www.instagram.com/{'reel' if m.group(1) == 'reel' else 'p'}/{m.group(2)}/" if m else None
MAX_BODY = 20_000


# ---------- round 10, slice K: the line under the page (the build, the operator, what is switched on) ----------
def page_status():
    try:
        from ..settings import page_status as line
        return line()
    except Exception:  # noqa: BLE001 - the footer never breaks the page
        from .. import config
        return f"Build {config.BUILD}"
# ---------- end round 10, slice K ----------


# ---------- round 10, slice D: the Connections panel (mvp/panel.py); a value goes in, only "set"/"not set" comes out
def connections_state():
    try:
        from .. import panel
        return panel.state()
    except Exception:  # noqa: BLE001 - the panel never breaks the page
        return {"rows": [], "sending": "", "key": ""}


def connections_post(body):
    """(status code, reply) for {"name", "value"} (seal it) or {"name", "remove": true}. The reply never holds the
    value; an error is a code and its plain words."""
    from .. import panel
    from .. import texts as T
    body = body if isinstance(body, dict) else {}
    name = str(body.get("name") or "")
    try:
        if body.get("remove"):
            panel.remove(name)
        else:
            value = body.get("value")
            panel.save(name, value if isinstance(value, str) else "")
    except panel.PanelError as e:
        return 400, {"error": e.code, "words": T.PANEL_ERRORS.get(e.code, T.PANEL_ERRORS["failed"])}
    except Exception:  # noqa: BLE001 - never a value or a trace in the reply
        return 400, {"error": "failed", "words": T.PANEL_ERRORS["failed"]}
    return 200, dict(connections_state(), ok=True)
# ---------- end round 10, slice D ----------


def _local(dt, tzname, with_day=True):
    t = dt.astimezone(ZoneInfo(tzname))
    clock = t.strftime("%-I:%M %p").lower()
    return f"{t.strftime('%a %-d %b')}, {clock}" if with_day else clock


LEAD_WORDS = "Reading your message"


def lead_step(steps, since, now, words=LEAD_WORDS):
    """The step lines with the wait before the first one kept as a line of its own. "Thinking" is the chat core's
    own step and starts only when its request is sent; the time from the message coming in until then (the older
    bot's reading, the turn's setup) is this line, so no time drops out of view and no count starts again at 0.
    With no step yet it is the only line; once steps come it stays only where it took a second or more."""
    if since is None:
        return steps
    whole = max(0, int(now - since))
    if not steps:
        return [{"text": words, "seconds": whole}]
    if whole - steps[0]["seconds"] >= 1:
        return [{"text": words, "seconds": whole}] + steps
    return steps


class WebChannel(Channel):
    name = "web"
    link_previews = True   # a link part is drawn as a card (YouTube thumbnail or a plain Instagram card)
    draws_cards = True     # a card carries a video's title, channel and length: no text line repeats them (finding 55)
    outbox_place = "in the Outbox panel"   # where an email that was not sent is, in the bot's reply
    poll_seconds = 0.2
    join_seconds = 1.2

    def __init__(self, port=8765, host="127.0.0.1", serve=True):
        self.inbox = queue.Queue()        # ("msg", Inbound) or ("control", dict), handled on the bot's own thread
        self.lock = threading.Lock()
        self.threads = {}                 # handle -> [{"id","ref","dir","text","at","reaction"}]
        self.busy = {}                    # handle -> messages received but not yet handled
        self.drafts = {}                  # handle -> the unchecked draft of the turn in hand (mvp42)
        self.steps = {}                   # handle -> the step lines of the turn in hand (mvp38)
        self.offset = timedelta(0)        # how far the test clock is ahead of the real one
        self.ready = False                # set by the bot once the search engines are loaded
        self.problem = None               # a start-up problem to show on the page
        self.bot = None
        self.token = secrets.token_urlsafe(18)
        self._ids = itertools.count(1)
        # fix pass 3, finding 65: the store drops an inbound reference it has handled before (a webhook sent twice),
        # so the page's references carry a stamp of this process: after a restart on the same store, "web-1" is new
        self.stamp = run_stamp()
        self._tick = False
        self.server = None
        self.bind_host = host   # checks of round 10: which Host headers the page answers (_Handler._host_ok)
        if serve:
            self.server = ThreadingHTTPServer((host, port), self._handler())
            self.port = self.server.server_address[1]
            # round 10, slice V5: the address the bot's links to this page start with (the browser's /vm view)
            self.base_url = f"http://{host}:{self.port}"
            threading.Thread(target=self.server.serve_forever, daemon=True).start()

    # ---------- the bot's side ----------
    def attach(self, bot):
        self.bot = bot

    def clock(self):
        return datetime.now(timezone.utc) + self.offset

    def receive(self):
        out = []
        while True:
            try:
                kind, payload = self.inbox.get_nowait()
            except queue.Empty:
                break
            if kind == "msg":
                out.append(payload)
            else:
                self._control(payload)
        return out

    def done(self, msg):
        with self.lock:
            self.busy[msg.handle] = max(0, self.busy.get(msg.handle, 0) - 1)
            self.steps.pop(msg.handle, None)
            # the next turn's count starts now: a message that waited behind this one, or nothing until one comes
            self.__dict__.setdefault("since", {}).pop(msg.handle, None)
            if self.busy[msg.handle] > 0:
                self.since[msg.handle] = time.monotonic()
            getattr(self, "drafts", {}).pop(msg.handle, None)

    def wants_tick(self):
        t, self._tick = self._tick, False
        return t

    def send(self, handle, text, link=None):
        n = next(self._ids)
        ref = f"web-{self.stamp}-{n}"
        with self.lock:
            self.threads.setdefault(handle, []).append(
                {"id": n, "ref": ref, "dir": "out", "text": text, "at": self.clock().isoformat(), "reaction": None,
                 "link": link})
        return ref

    def count(self, handle):
        """How many messages this person's thread holds (the wiring reads it before and after an answer, so the
        footer can say which messages it belongs to)."""
        with self.lock:
            return len(self.threads.get(handle, []))

    @staticmethod
    def _embed_fields(meta):
        """What the page needs to draw a source as a card: a YouTube video id read from the item's own link, or an
        Instagram permalink. Only from links of those two sites; anything else stays a plain link."""
        out = dict(meta or {})
        rows = []
        for s in out.get("sources") or []:
            s = dict(s)
            url = str(s.get("url") or "")
            m = re.match(r"^https://(?:www\.)?youtube\.com/watch\?v=([A-Za-z0-9_-]{6,20})(?:&|$)", url) or \
                re.match(r"^https://youtu\.be/([A-Za-z0-9_-]{6,20})(?:\?|$)", url)
            if s.get("platform") == "youtube" and m:
                s["video_id"] = m.group(1)
            if s.get("platform") == "instagram":
                s["permalink"] = instagram_permalink(url)
            rows.append(s)
        out["sources"] = rows
        return out

    def core_note(self, handle, note):
        """mvp41: who answered this person's last message (the chat core or the older bot) and code's reason."""
        with self.lock:
            if not hasattr(self, "core"):
                self.core = {}
            self.core[handle] = dict(note)

    def core_state(self, handle):
        from .. import config
        from ..brain import switches as SW
        from .. import brainwire as BW
        on = config.brain_on(handle)
        return {"on": on, "smart": SW.smart(), "model": BW.current_model(self.bot) if on else None,
                "draft": bool(on and BW.draft_on(self.bot)),
                "links": bool(on and BW.links_on(self.bot, handle)),   # mvp48: the links-only switch
                "models": list(BW.MODELS),
                "parts": [p for p in SW.PARTS + SW.ALONE if SW.on(p)] if on else [],
                "last": dict(getattr(self, "core", {}).get(handle) or {}) or None}

    def context_doc(self, handle):
        """mvp40: the personal context document of one person of people.json, each part by who wrote it."""
        from ..brain import notes as NT
        from ..brain import switches as SW
        person = self.bot.store.person(handle) if self.bot is not None and handle else None
        if not person:
            return None
        return dict(NT.page_data(self.bot, dict(person)), on=SW.on("context"))

    def context_post(self, body):
        """mvp40: the person's own edit from the page: their text replaced, or one kept line removed by its number.
        The page's token guards it, as it guards every write."""
        from ..brain import notes as NT
        handle = (body or {}).get("handle")
        person = self.bot.store.person(handle) if self.bot is not None and handle else None
        if not person:
            return None
        if body.get("undo") is True:
            return {"ok": NT.undo(self.bot.store, handle)}
        if isinstance(body.get("text"), str):
            ver = body.get("ver") if isinstance(body.get("ver"), int) and not isinstance(body.get("ver"), bool) else None
            return {"ok": NT.set_text(self.bot.store, handle, body["text"], ver,
                                      NT.day_of(dict(person), self.bot.clock()))}
        return {"ok": False}

    def taste_page(self, handle):
        """mvp59: what the person's thumbs were written down to, for their own page (lines and counts, no title)."""
        from ..brain import taste as TS
        person = self.bot.store.person(handle) if self.bot is not None and handle else None
        return TS.page_data(self.bot.store, handle) if person else None

    def taste_post(self, body):
        """mvp59: "clear" from the person's page: every thumb and line goes."""
        from .. import brainwire as BW
        handle = (body or {}).get("handle")
        if self.bot is None or not handle or not self.bot.store.person(handle) or body.get("clear") is not True:
            return None
        with self.bot.lock_for(handle):
            BW.taste_clear(self.bot, handle)
        return {"ok": True}

    def privacy_page(self, handle):
        """mvp59 (A-025, Proposed): the private topics and the names marked private in their library, each with
        whether they allowed it. Shown to that person only; none of it goes to a model or a log."""
        from .. import brainwire as BW
        person = self.bot.store.person(handle) if self.bot is not None and handle else None
        if not person:
            return None
        pv = BW.privacy_of(self.bot, handle)
        marked = BW.private_names(self.bot, dict(person)) if self.ready else []
        low = {n.lower() for n in pv["names"]}
        names = [{"name": n, "allowed": n.lower() in low} for n in marked[:BW.PRIVACY_NAMES_MAX]]
        from .. import outside as O
        # the words are code's own lists (mvp/outside.py; "other" is the rest of mvp/profile.py's wider list)
        return {"topics": [{"key": t, "allowed": t in pv["topics"],
                            "words": sorted(set(O.SENSITIVE[t].split())) if t in O.SENSITIVE else []}
                           for t in BW.PRIVACY_TOPICS],
                "names": names, "more": max(0, len(marked) - len(names)), "ready": bool(self.ready),
                # mvp60 (A-027, Proposed): counts only of what the small model's reading changed
                "reading": BW.privacy_reading(self.bot, dict(person)) if self.ready else None}

    def privacy_post(self, body):
        from .. import brainwire as BW
        handle = (body or {}).get("handle")
        if self.bot is None or not handle:
            return None
        with self.bot.lock_for(handle):
            got = BW.set_privacy(self.bot, handle, body.get("topics"), body.get("names"))
        return {"ok": True} if got is not None else None

    def send_meta(self, handle, meta):
        """mvp38: the footer of a chat core answer (code's sources, platform chips, steps and seconds), drawn by the
        page under the answer. Data built by code from checked rows; the page escapes every string."""
        n = next(self._ids)
        with self.lock:
            self.steps.pop(handle, None)
            getattr(self, "drafts", {}).pop(handle, None)
            self.threads.setdefault(handle, []).append(
                {"id": n, "ref": f"web-{self.stamp}-{n}", "dir": "out", "text": "", "at": self.clock().isoformat(),
                 "reaction": None, "link": None, "meta": self._embed_fields(meta)})

    def step(self, handle, words):
        """mvp38: a step line of the turn in hand (code's words), shown beside "typing" until the answer is out."""
        with self.lock:
            rows = self.steps.setdefault(handle, [])
            if not rows or rows[-1]["text"] != words:
                rows.append({"text": str(words)[:120], "at": time.monotonic()})

    def draft(self, handle, text):
        """mvp42: the answer as the model writes it, BEFORE code's check (None clears it). Shown only while the turn
        is in hand, marked as a draft; the page escapes it. Never stored in the thread."""
        with self.lock:
            if text and self.busy.get(handle, 0) > 0:
                self.drafts[handle] = str(text)[:4000]
            else:
                getattr(self, "drafts", {}).pop(handle, None)

    def send_link(self, handle, part):
        """A link part becomes a card on the page. Only the URL, our own title and a YouTube video ID are kept: the page
        loads YouTube's thumbnail and player, or Instagram's embed, in the viewer's browser. This server never fetches
        Instagram or YouTube media."""
        url = str(part.get("url") or "")
        if not re.match(r"^https?://", url, re.I):   # only web links become cards (never javascript: or data:)
            return self.send(handle, url)
        vid = part.get("video_id") if part.get("platform") == "youtube" else None
        if vid and not re.fullmatch(r"[A-Za-z0-9_-]{6,20}", str(vid)):
            vid = None
        card = {"url": url, "title": str(part.get("title") or "")[:200], "platform": part.get("platform"),
                "video_id": vid, "permalink": instagram_permalink(url) if part.get("platform") == "instagram" else None,
                "outside": bool(part.get("outside"))}   # an outside pick: the card says it is not from their saves
        if part.get("caption"):   # round 12, pass 3 (U4): a history card's one caption line (number, channel, day)
            card["caption"] = str(part.get("caption") or "")[:160]
        if part.get("compact"):   # round 12, pass 6 (X16): a list of more than 3 items, one compact row each
            card["compact"] = True
        if part.get("outside"):   # fix pass 2, finding 55: the card carries YouTube's channel name and the length
            card.update(channel=str(part.get("channel") or "")[:100] or None, length=part.get("length") or None)
        if part.get("platform") == "calendar":   # finding 56: a calendar card, with the .ics from the outbox beside it
            card.update(event_title=str(part.get("event_title") or "")[:200], when=str(part.get("when") or "")[:80],
                        outbox_id=part.get("outbox_id") if isinstance(part.get("outbox_id"), int) else None)
        return self.send(handle, url, link=card)

    def close(self):
        if self.server:
            self.server.shutdown()

    # ---------- the page's side ----------
    def post_message(self, handle, text, most=2000):
        text = (text or "").strip()[:most]
        if not text:
            return
        n = next(self._ids)
        ref = f"web-{self.stamp}-{n}"
        with self.lock:
            self.threads.setdefault(handle, []).append(
                {"id": n, "ref": ref, "dir": "in", "text": text, "at": self.clock().isoformat(), "reaction": None})
            if not self.busy.get(handle, 0):
                self.__dict__.setdefault("since", {})[handle] = time.monotonic()   # the turn's clock starts here
            self.busy[handle] = self.busy.get(handle, 0) + 1
            if hasattr(self, "core"):   # mvp41: who answers this message is not known yet
                self.core.pop(handle, None)
        self.inbox.put(("msg", Inbound(handle=handle, text=text, ref=ref)))

    def post_tapback(self, handle, ref, kind):
        if kind not in ("up", "down"):
            return
        with self.lock:
            for m in self.threads.get(handle, []):
                if m["ref"] == ref and m["dir"] == "out":
                    m["reaction"] = kind
                    break
            else:
                return
            if not self.busy.get(handle, 0):
                self.__dict__.setdefault("since", {})[handle] = time.monotonic()
            self.busy[handle] = self.busy.get(handle, 0) + 1
        self.inbox.put(("msg", Inbound(handle=handle, tapback=kind, tapback_ref=ref)))

    def post_feedback(self, handle, ref, n, kind):
        """mvp58: a thumb on one card of a chat core answer. The card is found in this server's own copy of the
        answer's footer (`ref`: the footer's message, `n`: the source's number); nothing else the page sends is
        used. It is not a message: no turn starts and no timer runs. -> True when the card was found."""
        kind = kind if kind in ("up", "down") else None
        with self.lock:
            rows = self.threads.get(handle, [])
            at = next((i for i, m in enumerate(rows) if m.get("ref") == ref and m.get("meta")), None)
            if at is None:
                return False
            meta = rows[at]["meta"]
            src = next((s for s in meta.get("sources") or [] if s.get("n") == n and s.get("kind") in ("item", "web")),
                       None)
            if src is None:
                return False
            src["fb"] = kind
            ask = next((m.get("text") or "" for m in reversed(rows[:at]) if m.get("dir") == "in"), "")
            payload = {"op": "feedback", "handle": handle, "kind": kind, "source": dict(src),
                       "links": bool(meta.get("links")), "ask": ask, "hidden": bool(meta.get("unlocked"))}
        self.inbox.put(("control", payload))
        return True

    def post_control(self, payload):
        self.inbox.put(("control", payload))

    def _control(self, c):
        """Clock moves and 'start over', run on the bot's thread so they never race a run in progress."""
        bot = self.bot
        op = c.get("op")
        if op == "add_minutes":
            self.offset += timedelta(minutes=max(0, min(int(c.get("minutes") or 0), 60 * 24 * 60)))
        elif op == "to_next" and bot:
            now = self.clock()
            nxt = [datetime.fromisoformat(r["next_run_at"]) for r in bot.store.rules(c.get("handle"), statuses=("active",))
                   if r.get("next_run_at")]
            nxt = [t for t in nxt if t > now]
            if nxt:
                self.offset += (min(nxt) - now) + timedelta(seconds=1)
        elif op == "feedback" and bot:
            from .. import brainwire as BW
            with bot.lock_for(c.get("handle")):
                BW.card_feedback(bot, c.get("handle"), c.get("source"), c.get("kind"), c.get("links"), c.get("ask"),
                                 self.clock(), hidden=bool(c.get("hidden")))
        elif op == "start_over" and bot:
            handle = c.get("handle")
            with bot.lock_for(handle):  # not in the middle of an answer to this person
                person = bot.store.person(handle)
                # "Start over" (with_welcome) runs the whole setup again from its first message (slice 6): consent,
                # then the read of the person; the other button keeps the consent and the setup
                agreed = bool(person and person["consent_version"]) and not c.get("with_welcome")
                # section 20 review: the version the person agreed to is kept as it was (never "+anthropic" for a
                # person who was shown the OpenAI-only text)
                kept_version = person["consent_version"] if agreed else None
                bot.store.delete_person_data(handle)
                bot.load_people()
                if agreed and bot.store.person(handle):
                    bot.store.set_consent(handle, kept_version)
                with self.lock:
                    self.threads[handle] = []
                    self.busy[handle] = 0
                self.offset = timedelta(0)
                if c.get("with_welcome") and bot.store.person(handle):
                    from ..texts import consent   # section 20: names Anthropic while a Claude model is set
                    from ..videoask import consent_note   # round 11, slice Q
                    # the setup's first message, as a new person gets it (round 11 fix, B, V2: remembered when it
                    # holds the Google line)
                    from ..config import brain_on
                    if brain_on(handle):   # mvp36 fix2 (A2-01): the text names Anthropic; remembered
                        from ..store import now_iso
                        from ..texts import mark_brain_shown
                        mark_brain_shown(bot.store, handle, now_iso(bot.clock()))
                    bot.send(handle, consent(handle) + consent_note(bot.store, handle))
        self._tick = True

    def state(self, handle):
        bot = self.bot
        people = bot.store.q("SELECT handle, name, timezone, consent_version FROM people ORDER BY handle") if bot else []
        if not people:
            return {"people": [], "ready": self.ready, "build": page_status()}
        me = next((p for p in people if p["handle"] == handle), people[0])
        tz = me["timezone"]
        now = self.clock()
        rules = []
        from ..schedule import describe
        from ..schema import RuleSpec
        from ..store import numbered
        # the number the bot itself uses for the rule ("stop 3"), never its place in this list
        for i, r in numbered(bot.store.rules(me["handle"])):
            spec = RuleSpec.model_validate(r["spec"])
            nxt = datetime.fromisoformat(r["next_run_at"]) if r.get("next_run_at") else None
            rules.append({"number": i, "goal": spec.content.goal, "when": describe(spec.when), "status": r["status"],
                          # random moments are never shown in advance (DESIGN.md section 1)
                          "next": _local(nxt, tz) if nxt and r["status"] == "active" and spec.when.type != "random"
                          else None})
        with self.lock:
            msgs = [dict(m, time=_local(datetime.fromisoformat(m["at"]), tz)) for m in self.threads.get(me["handle"], [])]
            busy = self.busy.get(me["handle"], 0) > 0
            steps = [{"text": x["text"], "seconds": int(time.monotonic() - x["at"])}
                     for x in self.steps.get(me["handle"], [])] if busy else []
            if busy and (steps or self.ready):   # while the library loads the page words the wait itself
                steps = lead_step(steps, self.__dict__.get("since", {}).get(me["handle"]), time.monotonic())
            draft = getattr(self, "drafts", {}).get(me["handle"]) if busy else None
        todos = self.todos_panel(me["handle"], tz)
        outbox = [{"id": o["id"], "kind": o["kind"], "subject": o["subject"], "via": o["via"],
                   "time": _local(datetime.fromisoformat(o["at"]), tz)} for o in bot.store.outbox(me["handle"])]
        imports = [{"status": r["status"], "time": _local(datetime.fromisoformat(r["at"]), tz),
                    "new": sum(json.loads(r["new_counts"] or "{}").values())}
                   for r in bot.store.q("SELECT status, at, new_counts FROM imports WHERE handle=? ORDER BY id DESC "
                                        "LIMIT 3", (me["handle"],))]
        importing = me["handle"] in getattr(bot.refresher, "busy", ())
        profile = self.profile_panel(me["handle"])
        return {"people": [{"handle": p["handle"], "name": p["name"] or p["handle"]} for p in people],
                "me": me["handle"], "agreed": bool(me["consent_version"]), "ready": self.ready, "busy": busy,
                "steps": steps, "draft": draft, "problem": self.problem,
                "now": _local(now, tz), "timezone": tz, "ahead_minutes": int(self.offset.total_seconds() // 60),
                "messages": msgs, "rules": rules, "todos": todos, "outbox": outbox, "imports": imports,
                "importing": importing, "profile": profile,
                "core": self.core_state(me["handle"]),   # mvp41: who answers, and why the last answer was whose
                "build": page_status()}   # round 10, slice K: the footer

    def profile_panel(self, handle):
        """The Profile panel (slice 6): interests with their level and whether confirmed, direction, preferences,
        email and whether it is confirmed, time zone, quiet hours and the setup step."""
        from .. import profile as P
        from .. import texts as T
        prof = P.get(self.bot.store, handle)
        step = (self.bot.store.get_state(f"onboard:{handle}") or {}).get("step")
        return {"interests": [{"topic": i["topic"], "level": P.LEVEL_PLAIN.get(i.get("level")) if i.get("level") else None,
                               "confirmed": bool(i.get("confirmed") or i.get("source") != "guess"),
                               "counts": P.count_words(i) if i.get("source") == "guess" else ""}
                              for i in prof["interests"]],
                "direction": prof["direction"], "prefs": P.pref_words(prof["prefs"])
                + (["no level guessing"] if prof["prefs"].get("guess_level") is False else []),
                "notes": prof["notes"], "email": prof["email"], "email_verified": prof["email_verified"],
                "timezone": prof["timezone"], "quiet": T.quiet_words(prof["quiet"]), "setup": step}

    def upload(self, handle, filename, stream, length):
        """The upload box: an export file goes to the person's inbox (refresh.py), and the inbox is looked at next."""
        from .. import config
        from ..refresh import inbox_name, save_upload, shared_inboxes
        bot = self.bot
        if not bot or not bot.store.person(handle):
            raise ValueError("unknown person")
        if inbox_name(handle) in shared_inboxes(bot.store):
            raise ValueError("this person's inbox folder has the same name as another person's")
        if length <= 0 or length > config.UPLOAD_MAX_MB * 1024 * 1024:
            raise ValueError("too large")
        path = save_upload(handle, filename, stream, length)
        bot.refresher.nudge(path)
        self._tick = True
        return os.path.basename(path)

    def todos_panel(self, handle, tz):
        """The person's lists: open to-dos numbered as the bot numbers them, then the last few done, by list."""
        bot = self.bot
        now = self.clock()
        lists = {}
        numbers = {t["id"]: i for i, t in enumerate(bot.store.todos(handle), 1)}
        for t in bot.store.all_todos(handle):
            name = t.get("list") or "todo"
            box = lists.setdefault(name, {"list": name, "open": [], "done": []})
            row = {"text": t["text"], "url": t["url"] if re.match(r"^https?://", t["url"] or "", re.I) else None}
            if t["done_at"]:
                box["done"].append(dict(row, at=t["done_at"]))
            else:
                due = datetime.fromisoformat(t["due_at"]) if t.get("due_at") else None
                box["open"].append(dict(row, number=numbers.get(t["id"]), due=_local(due, tz) if due else None,
                                        overdue=bool(due and due < now)))
        for box in lists.values():
            box["done"] = sorted(box["done"], key=lambda r: r["at"], reverse=True)[:5]
            for r in box["done"]:
                r.pop("at", None)
        return sorted(lists.values(), key=lambda b: (b["list"] != "todo", b["list"]))

    def outbox_item(self, handle, item_id):
        """One email or calendar file of this person's outbox, to read on the page: its plain text, its HTML (shown
        in a sandboxed frame), and the names of its attachments. Only files inside MVP_HOME/outbox are read."""
        from email import policy
        from email.parser import BytesParser
        from .. import config
        bot = self.bot
        row = bot.store.one("SELECT * FROM outbox WHERE id=? AND handle=?", (item_id, handle))
        if not row:
            return None
        if not row["path"]:   # a code email that went out by SMTP: listed, not kept
            return {"id": row["id"], "kind": row["kind"], "subject": row["subject"], "via": row["via"],
                    "text": "This email was sent. Its code is not kept here.", "html": None, "attachments": []}
        root = os.path.realpath(config.OUTBOX)
        path = os.path.realpath(row["path"])
        if not path.startswith(root + os.sep) or not os.path.isfile(path):
            return None
        out = {"id": row["id"], "kind": row["kind"], "subject": row["subject"], "via": row["via"],
               "text": "", "html": None, "attachments": []}
        with open(path, "rb") as f:
            raw = f.read()
        if row["kind"] == "email":
            m = BytesParser(policy=policy.default).parsebytes(raw)
            out["to"] = str(m["To"] or "")
            plain, html = m.get_body(("plain",)), m.get_body(("html",))
            out["text"] = plain.get_content() if plain else ""
            out["html"] = html.get_content() if html else None
            out["attachments"] = [a.get_filename() or "file" for a in m.iter_attachments()]
        else:
            out["text"] = raw.decode("utf-8", "replace")
        return out

    def _handler(self):
        ch = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *a):  # messages hold personal text: nothing is logged
                pass

            def _json(self, code, obj):
                body = json.dumps(obj).encode()
                self.send_response(code)
                self.send_header("Content-Type", "application/json")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def _ok(self):
                return hmac.compare_digest(self.headers.get("X-Test-Token") or "", ch.token)

            # ---------- checks of round 10 (acting): only requests addressed to this page ----------
            # GET / hands out the page's token. A web page elsewhere whose name is made to point at 127.0.0.1 (DNS
            # rebinding) could read it and then say "send" for the person. On this machine's own address the page
            # answers only the names of this machine; when it listens on another address (a phone on the same
            # network), the check is the one who runs it.
            def _host_ok(self):
                if str(ch.bind_host) not in ("127.0.0.1", "localhost", "::1"):
                    return True
                port = getattr(ch, "port", None)
                want = {f"127.0.0.1:{port}", f"localhost:{port}", f"[::1]:{port}"}
                # Live check of 19 Nov: a page reached through a preview address (a cloud machine's forwarded port)
                # arrives under that address's name. MVP_PAGE_HOSTS names the extra hosts this page answers
                # ("preview.example,preview.example:443"), or "*" for any: only for a machine no browser runs on.
                more = {x.strip().lower() for x in (os.environ.get("MVP_PAGE_HOSTS") or "").split(",") if x.strip()}
                got = (self.headers.get("Host") or "").strip().lower()
                return got in want or "*" in more or got in more

            def do_GET(self):
                if not self._host_ok():
                    return self._json(421, {"error": "host"})
                path, _, query = self.path.partition("?")
                if path in ("/", "/index.html", "/chat"):
                    with open(CHAT_PAGE if path == "/chat" else PAGE, encoding="utf-8") as f:
                        body = f.read().replace("__TOKEN__", ch.token).encode()
                    self.send_response(200)
                    self.send_header("Content-Type", "text/html; charset=utf-8")
                    self.send_header("Cache-Control", "no-store")
                    self.send_header("Content-Length", str(len(body)))
                    self.end_headers()
                    self.wfile.write(body)
                    return
                if path == "/api/state":
                    if not self._ok():
                        return self._json(403, {"error": "token"})
                    from urllib.parse import parse_qs
                    handle = (parse_qs(query).get("as") or [None])[0]
                    return self._json(200, ch.state(handle))
                # ---------- round 10, slice D: the Connections panel (states only, never a value) ----------
                if path == "/api/connections":
                    if not self._ok():
                        return self._json(403, {"error": "token"})
                    return self._json(200, connections_state())
                if path == "/api/context":   # mvp40: the personal context document, for the page's panel
                    if not self._ok():
                        return self._json(403, {"error": "token"})
                    from urllib.parse import parse_qs
                    got = ch.context_doc((parse_qs(query).get("as") or [None])[0])
                    return self._json(200, got) if got else self._json(404, {"error": "not found"})
                # ---------- end round 10, slice D ----------
                if path in ("/api/taste", "/api/privacy"):   # mvp59: two panels of the person's own page
                    if not self._ok():
                        return self._json(403, {"error": "token"})
                    from urllib.parse import parse_qs
                    who = (parse_qs(query).get("as") or [None])[0]
                    got = ch.taste_page(who) if path == "/api/taste" else ch.privacy_page(who)
                    return self._json(200, got) if got else self._json(404, {"error": "not found"})
                if path == "/api/outbox":
                    if not self._ok():
                        return self._json(403, {"error": "token"})
                    from urllib.parse import parse_qs
                    q = parse_qs(query)
                    try:
                        item_id = int((q.get("id") or ["0"])[0])
                    except ValueError:
                        return self._json(400, {"error": "id"})
                    got = ch.outbox_item((q.get("as") or [None])[0], item_id)
                    return self._json(200, got) if got else self._json(404, {"error": "not found"})
                # ---------- round 10, slice V5: the browser's take-over view (its own key per run) ----------
                if path in ("/vm", "/api/vm/frame"):
                    from .. import browser_vm
                    if browser_vm.handle_get(self, path, query):
                        return
                # ---------- end round 10, slice V5 ----------
                self._json(404, {"error": "not found"})

            def do_POST(self):
                if not self._host_ok():
                    return self._json(421, {"error": "host"})
                # ---------- round 10, slice V5: the take-over view's clicks and keys (its own key, never logged) ------
                if self.path.partition("?")[0] == "/api/vm/input":
                    from .. import browser_vm
                    if browser_vm.handle_post(self, "/api/vm/input", self.path.partition("?")[2]):
                        return
                # ---------- end round 10, slice V5 ----------
                if not self._ok():
                    return self._json(403, {"error": "token"})
                if self.path.startswith("/api/upload"):   # a raw file body, streamed to the inbox
                    from urllib.parse import parse_qs
                    q = parse_qs(self.path.partition("?")[2])
                    try:
                        name = ch.upload((q.get("as") or [None])[0], (q.get("name") or ["export.zip"])[0], self.rfile,
                                         int(self.headers.get("Content-Length") or 0))
                    except ValueError as e:
                        return self._json(400, {"error": str(e)})
                    return self._json(200, {"ok": True, "name": name})
                n = int(self.headers.get("Content-Length") or 0)
                if n > MAX_BODY:
                    return self._json(413, {"error": "too long"})
                try:
                    body = json.loads(self.rfile.read(n) or b"{}")
                except ValueError:
                    return self._json(400, {"error": "json"})
                if self.path == "/api/send":
                    ch.post_message(body.get("handle"), body.get("text"))
                elif self.path == "/api/tapback":
                    ch.post_tapback(body.get("handle"), body.get("ref"), body.get("kind"))
                elif self.path == "/api/control":
                    ch.post_control(body)
                elif self.path == "/api/model":   # mvp41: the page's model picker (a known model only)
                    from .. import brainwire as BW
                    if ch.bot is None or not BW.set_model(ch.bot, body.get("model")):
                        return self._json(400, {"error": "model"})
                elif self.path == "/api/draft":   # mvp42: the page's draft switch (true or false only)
                    from .. import brainwire as BW
                    if ch.bot is None or not BW.set_draft(ch.bot, body.get("on")):
                        return self._json(400, {"error": "draft"})
                elif self.path == "/api/feedback":   # mvp58: a thumb on one card (up, down, or taken back)
                    if not ch.post_feedback(body.get("handle"), body.get("ref"), body.get("n"), body.get("kind")):
                        return self._json(400, {"error": "feedback"})
                elif self.path == "/api/links":   # mvp48: the page's links-only switch (true or false only)
                    from .. import brainwire as BW
                    if ch.bot is None or not BW.set_links(ch.bot, body.get("handle"), body.get("on")):
                        return self._json(400, {"error": "links"})
                elif self.path == "/api/context":   # mvp40: their own text, or one line removed
                    got = ch.context_post(body)
                    if got is None:
                        return self._json(404, {"error": "not found"})
                    return self._json(200 if got["ok"] else 409, got)
                elif self.path in ("/api/taste", "/api/privacy"):   # mvp59
                    got = ch.taste_post(body) if self.path == "/api/taste" else ch.privacy_post(body)
                    if got is None:
                        return self._json(400, {"error": "input"})
                    return self._json(200, got)
                elif self.path == "/api/connections":   # round 10, slice D: seal or remove one value
                    code, out = connections_post(body)
                    body = None   # the value is not kept a moment longer than the seal needs
                    return self._json(code, out)
                else:
                    return self._json(404, {"error": "not found"})
                self._json(200, {"ok": True})

        return Handler
