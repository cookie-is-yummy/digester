"""The chat core's personal context document, read from and written to the app's context (mvp64).

brain/notes.py was the document's own keeper. With the app's context kept on this server (context_store.py), that
is the one copy: notes.py is handed this port (through the bot's store) and reads and writes through it. The chat
core still sees the four sections its prompt names, until the prompt's next version; this maps between the two.

    the app's section            the chat core's section
    about, interests, preferences   about
    working_toward                  direction
    right_now                       coming_up when it has an end (its `until`); recent when it has none, or when
                                    the chat core wrote it as recent
    user_input (their own text)     about, as their own lines; the assistant cannot change them

Who wrote a line: the person's lines, their own text, and a quote of theirs that code checked word for word (kept by
`remember`) are "you"; every other line of the AI's is "assistant". A line about one project is not read here yet.

What the assistant writes goes in as proposals, checked by the app's rules: an edit aimed at one of the person's own
lines becomes a suggestion they see on the context page, and their line stays as it was.

The app has one "Right now" section and the chat core's prompt still has two. A line the chat core wrote as recent
ends a week later, one millisecond past midnight; that millisecond is how it is told from a dated line that happens
to end the same day. It goes with the prompt's next version, which reads the app's sections as they are.

mvp67: under the next prompt (switches.next10) the document is read in the app's sections (each line says its own:
`app`, and `stated` for one code kept from a message), and neither mark is written: a line kept from a message is
"stated" with no `verbatim`, and a line for now ends a week after it was made, to the second (ends_week). A line
this code dates ends on a midnight, so a line of the AI's that ends off a midnight and a week after it was made is
a line for now, shown with no date. Both marks are still read, for the lines written before and for the prompt in use until the next one is the
default."""
from datetime import date, datetime, timedelta, timezone

from ..brain import notes as NT
from ..brain import switches as SW
from . import context as CX

WEEK = NT.RECENT_DAYS
SECTION_IN = {"about": "about", "interests": "about", "preferences": "about", "working_toward": "direction"}
SECTION_OUT = {"about": "about", "direction": "working_toward", "coming_up": "right_now", "recent": "right_now"}
REMEMBER_TO = {"goal": "working_toward", "skill": "about", "wording": "about", "preference": "preferences",
               "situation": "right_now"}
PROJECT_LINES = 30                  # a project's own lines read in its chats (mvp76; app-branch A-009's cap)
ELSEWHERE = [{"kind": "chat", "id": "other-channel"}]   # a turn that came by a channel the app does not list


def _iso(day):
    return f"{day.isoformat()}T00:00:00.000Z"


def _day(iso):
    try:
        return datetime.fromisoformat(str(iso).replace("Z", "+00:00")).astimezone(timezone.utc)
    except ValueError:
        return None


def ends(until):
    """A line good through the day `until` -> when it ends (the start of the next day)."""
    return _iso(until + timedelta(days=1))


def ends_week(now_s):
    """mvp67: a line for now, made at `now_s` (seconds) -> when it ends under the next prompt: a week after it was
    made, to the second. A dated line ends on a midnight, so the two are told apart by what they are, with no
    mark; one made on the stroke of midnight ends a second later."""
    end = datetime.fromtimestamp(int(now_s), timezone.utc) + timedelta(days=WEEK)
    if end.hour == end.minute == end.second == 0:
        end += timedelta(seconds=1)
    return CX.iso_of(end.timestamp() * 1000)


def ends_recent(day):
    """A recent line of `day` -> when it ends: after the usual week, marked as a recent line's end."""
    return f"{(day + timedelta(days=WEEK + 1)).isoformat()}T00:00:00.001Z"


class NotesPort:
    def __init__(self, context, evidence_of=None, scope_of=None, project_of=None):
        self._context = context             # the context store, or what gives the one in use now
        self.evidence_of = evidence_of      # (person) -> the evidence of the turn in hand, as the app names it
        # mvp76 (A-041): the project of the chat in hand. scope_of(person) -> None, or {"project": its id,
        # "chain": [it, its parents], "memory": whether its chats read and write the general lines}.
        # project_of(person) -> what the project itself gives the chat (name, instructions, texts), or None.
        self.scope_of = scope_of
        self.project_of = project_of

    def scope(self, h):
        try:
            return self.scope_of(h) if self.scope_of is not None else None
        except Exception:  # noqa: BLE001 - no scope is the safe reading: the general document, as before
            return None

    def project(self, h):
        return self.project_of(h) if self.project_of is not None and self.scope(h) else None

    def _tag(self, h, proposal):
        """A line written in a chat of a project whose memory switch is off is that project's own (in code)."""
        sc = self.scope(h)
        if sc and not sc["memory"]:
            proposal["projectId"] = sc["project"]
        return proposal

    @property
    def context(self):
        return self._context() if callable(self._context) else self._context

    # ---------- reading ----------
    def version(self, h):
        return self.context.version(h)

    def never(self, h):
        return [n["text"] for n in self.context.peek(h)["neverMention"]]

    def lines(self, h, now=None):
        """The document as notes.py reads it: [{sec, text, by, at, until, ...}], lines past their end left out."""
        snap = self.context.peek(h)
        now = now or datetime.fromtimestamp(self.context.clock(), timezone.utc)
        order = {s: n for n, s in enumerate(CX.LINE_SECTIONS)}
        out = []
        sc, own = self.scope(h), 0
        from .. import memorytidy as MT
        most = PROJECT_LINES if not MT.on() else float("inf")     # mvp96 (W-B6): every line, with the switch
        for x in sorted(snap["lines"], key=lambda x: (order[x["section"]], x["position"], x["id"])):
            pid = x.get("projectId")
            if CX.flag_never(x["text"], snap["neverMention"]):
                continue
            if pid is None:
                if sc and not sc["memory"]:
                    continue             # the project's chats keep to the project's own lines
            elif not sc or pid not in sc["chain"] or own >= most:
                continue                 # a project's lines are never read outside it
            end, made = _day(x.get("expiresAt")), _day(x["createdAt"])
            if end is not None and end <= now:
                continue
            at = (made or now).date().isoformat()
            line = {"text": x["text"], "at": at, "until": None, "id": x["id"], "version": x["version"],
                    "author": x["author"], "app": x["section"],
                    "stated": x["author"] != "person" and x.get("provenance") == "stated",
                    "by": "you" if x["author"] == "person" or (
                        x.get("provenance") == "stated" and any(e.get("verbatim") is True for e in x["evidence"]))
                    else "assistant"}
            if pid is not None:
                own += 1
                line["project"] = True
            if x["section"] != "right_now":
                line["sec"] = SECTION_IN[x["section"]]
            elif end is None:
                line.update(sec="recent", keep=True)       # theirs to end: it does not age out here
            else:
                if end.microsecond == 1000 and end.second == end.minute == end.hour == 0:
                    line["sec"] = "recent"            # the chat core wrote it as a recent line (ends_recent)
                elif x["author"] != "person" and made is not None and (end.hour or end.minute or end.second) \
                        and abs((end - made).total_seconds() - WEEK * 86400) <= 5:
                    line["sec"] = "recent"            # mvp67: a week after it was made, to the second (ends_week)
                else:
                    line.update(sec="coming_up", until=(end - timedelta(milliseconds=1)).date().isoformat())
            out.append(line)
        out = out[:NT.DOC_LINES]
        day = (_day(snap["userInput"].get("updatedAt")) or now).date()
        for x in NT.parse(snap["userInput"]["markdown"], day) if not (sc and not sc["memory"]) else []:
            if not CX.flag_never(x["text"], snap["neverMention"]):
                out.append(dict(x, by="you", input=True, keep=True))
        return out[:NT.DOC_LINES]

    # ---------- writing ----------
    def _week(self, today):
        """When a line for now ends: the next prompt's way (no mark), else the marked end of the prompt in use."""
        return ends_week(self.context.clock()) if SW.next10() else ends_recent(today)

    def _evidence(self, h, **more):
        ev = (self.evidence_of(h) if self.evidence_of is not None else None) or ELSEWHERE
        return [dict(e, **more) for e in ev]

    def _person(self, h, parts):
        now = CX.iso_of(self.context.clock() * 1000)
        return self.context.change(h, {"changeId": CX.new_id("change").replace("-", ""), "at": now, "changes": parts})

    def remember(self, h, text, category, today):
        """Their own words of this message, checked by code: kept as a line they stated. -> the text, or None."""
        t = " ".join(str(text or "").split())[:NT.LINE_MAX]
        if not t or any(NT._squash(x["text"]) == NT._squash(t) for x in self.lines(h)):
            return None
        section = REMEMBER_TO.get(category, "right_now")
        p = self._tag(h, {"op": "add", "section": section, "text": t, "provenance": "stated",
                          "evidence": self._evidence(h) if SW.next10() else self._evidence(h, verbatim=True)})
        if section == "right_now":
            p["expiresAt"] = self._week(today)
        _snap, out = self.context.propose(h, [p])
        return t if out and out[0]["result"] == "kept" else None

    def _id_of(self, h, text):
        """mvp83 (app-branch C-B6): the id of the line now holding these words, so the app's note can open it."""
        want = NT._squash(text)
        for x in self.context.peek(h)["lines"]:
            if NT._squash(x["text"]) == want:
                return {"lineId": x["id"]}
        return {}

    def apply(self, h, edits, today, judge=None):
        """The assistant's changes of one sent answer (each checked again by notes.ai_problem, then by the app's
        rules). -> what changed, for the line under the answer; "suggested" when it was one of their own lines."""
        changes = []
        for e in edits or []:
            lines = self.lines(h)
            never = self.never(h)
            if NT.ai_problem(e.get("action"), e.get("text"), e.get("old"), e.get("section"), e.get("until"), lines,
                             never, today, judge=judge):
                continue
            k = NT._find(lines, e.get("old")) if e["action"] in ("replace", "remove") else None
            was = lines[k] if k is not None else None
            if was is not None and was.get("input"):
                continue                 # their own text: only they change it
            if e["action"] == "remove":
                _s, out = self.context.propose(h, [{"op": "remove", "lineId": was["id"],
                                                    "baseVersion": was["version"]}])
                if out[0]["result"] == "kept":
                    changes.append({"action": "removed", "text": was["text"], "lineId": was["id"]})
                elif out[0]["result"] == "suggested":
                    changes.append({"action": "suggested", "text": was["text"], "to": None, "lineId": was["id"]})
                continue
            sec, until = e.get("section"), e.get("until") or None
            app = e.get("app") if e.get("app") in CX.LINE_SECTIONS else None   # mvp67: the section as the app names it
            if was is not None and sec is None:
                sec, until, app = was["sec"], until or was.get("until"), was.get("app")
            sec = sec or "recent"
            new = [x["text"] for x in NT.parse(e.get("text"), today)]
            end = ends(date.fromisoformat(until)) if until else self._week(today) if sec == "recent" else None
            adds = [self._tag(h, {"op": "add", "section": app or SECTION_OUT[sec], "text": t,
                                  "provenance": "inferred", "evidence": self._evidence(h), "expiresAt": end})
                    for t in new]
            if was is None:
                _s, out = self.context.propose(h, adds)
                kept = [o["proposal"]["text"] for o in out if o["result"] == "kept"]
                if kept:
                    changes.append({"action": "added", "text": "\n".join(kept), **self._id_of(h, kept[0]),
                                    "section": NT.APP_TITLES[app or SECTION_OUT[sec]] if SW.next10()
                                    else NT.TITLES[sec]})
                continue
            if was["author"] == "person":
                # one of their own lines: never changed by the assistant; they are shown the suggestion
                _s, out = self.context.propose(h, [{"op": "update", "lineId": was["id"], "baseVersion": was["version"],
                                                    "text": " ".join(new)[:NT.LINE_MAX],
                                                    "evidence": self._evidence(h)}])
                if out[0]["result"] == "suggested":
                    changes.append({"action": "suggested", "text": was["text"], "to": " ".join(new)[:NT.LINE_MAX],
                                    "lineId": was["id"]})
                continue
            same_place = sec == was["sec"] and (until or None) == (was.get("until") or None) and \
                (app or was.get("app")) == was.get("app")
            first = [{"op": "update", "lineId": was["id"], "baseVersion": was["version"], "text": new[0],
                      "evidence": self._evidence(h)}] if same_place else \
                [{"op": "remove", "lineId": was["id"], "baseVersion": was["version"]}]
            _s, out = self.context.propose(h, first + adds[1 if same_place else 0:])
            if out[0]["result"] == "kept":
                changes.append({"action": "changed", "text": was["text"], "to": "\n".join(new),
                                **({"lineId": was["id"]} if same_place else self._id_of(h, new[0])),
                                "section": NT.APP_TITLES[app or SECTION_OUT[sec]] if SW.next10()
                                else NT.TITLES[sec]})
        return changes

    def never_set(self, h, words, allow=False):
        w = " ".join(str(words or "").split())[:60]
        if not NT._squash(w):
            return False
        have = [n for n in self.context.peek(h)["neverMention"] if NT._squash(n["text"]) == NT._squash(w)]
        if allow:
            if have:
                self._person(h, [{"type": "never.remove", "id": n["id"]} for n in have])
            return bool(have)
        if not have:
            self._person(h, [{"type": "never.add", "entry": {"id": CX.new_id("nvm").replace("-", ""), "text": w}}])
        return True

    def forget_all(self, h):
        """"forget my notes": everything the chat core reads goes. A line about one project is not read here, and
        stays for its project's page."""
        snap = self.context.peek(h)
        parts = [{"type": "line.remove", "id": x["id"]} for x in snap["lines"] if x.get("projectId") is None]
        if snap["userInput"]["markdown"]:
            parts.append({"type": "input.set", "markdown": ""})
        if parts:
            self._person(h, parts)
        return len(parts)


def seed_from(store, clock=None):
    """-> (person) -> the app's context made from the document kept the older way (read once), or None.
    `clock` (seconds) is the day it is read on; the real day when none is given (a test gives its own)."""
    def seed(h):
        doc = NT.load_kept(store, h)
        today = (datetime.fromtimestamp(clock(), timezone.utc) if clock else datetime.now(timezone.utc)).date()
        lines = NT.aged(NT.moved_in(doc, today), today)     # what is past its time is not brought over
        if not lines and not doc["never"]:
            return None
        snap, last = CX.empty(), {}
        for n, w in enumerate(doc["never"]):
            snap["neverMention"].append({"id": f"nvm_old{n}", "text": w, "createdAt": _iso(today)})
        for n, x in enumerate(lines):
            text = " ".join(str(x.get("text") or "").split())[:CX.MAX_LINE_LENGTH]
            sec = SECTION_OUT.get(x.get("sec"), "about")
            mine = x.get("by") != "assistant"
            if not text or (not mine and CX.flag_never(text, snap["neverMention"])):
                continue
            at = NT._day(x.get("at")) or today
            end = None
            if x.get("until") and NT._day(x["until"]):
                end = ends(NT._day(x["until"]))
            elif x.get("sec") == "recent":
                end = ends_recent(at)
            last[sec] = CX.position_after(last.get(sec))
            line = {"id": f"{'ctu' if mine else 'ctx'}_old{n}", "author": "person" if mine else "ai", "section": sec,
                    "text": text, "position": last[sec], "projectId": None, "expiresAt": end, "evidence": [],
                    "version": 1, "createdAt": _iso(at), "updatedAt": _iso(at)}
            if not mine:
                line.update(provenance="inferred", writtenBy="chat")
            snap["lines"].append(line)
        return snap
    return seed
