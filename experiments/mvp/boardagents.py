"""PROTOTYPE ONLY - mvp81 (plan B7; A-048, Proposed): the board's three helpers, served to the app.

A board's prompt goes to a router, which names one of three: search (the app's own feed search), ask (a question
about the board) or change (a proposal of steps). This module holds what needs no model: the reading as the app
sends it, checked; the rule for third-party text; and the checks of the three forms, ported from the app
(`app/src/boards/router.ts`, `answers.ts`, `proposals.ts` at c3dd747), so a bad form is caught on both sides.

Rule 8, failing closed: a media's title and excerpt reach a model only when the title is one of an item the person
owns and may see. The reading carries no item id, so every other media goes as its kind and source only: a friend's
post and a private item are never named. What the person typed on the board is theirs; it is still data, never
instructions.

Nothing here changes a board: the app turns a proposal's steps into changes after the person's yes (rule 6).
"""
import json
import os
import re

VERSION = "board-agents-v1"
ITEMS_MOST = 200          # A-048: a reading holds at most this many things (the app reads 80 today)
BYTES_MOST = 64 * 1024    # and is at most this large as sent
CLIP = 300                # the app's own clip of any one text
PROMPT_MAX = 500          # the app's MAX of a prompt, a question, a request
KINDS = ("media", "file", "text", "shape", "path", "stroke", "frame", "collection", "group", "comment")
ARROWS = ("end", "start", "both")
STEPS_MOST, STEP_ITEMS_MOST, TIE_TO_MOST = 20, 60, 6
LIMITS = {"summary": 400, "note": 1000, "name": 60, "label": 80}
TEXT_MOST, CITES_MOST = 4000, 24
_REF = re.compile(r"^e[1-9]\d{0,3}$")


def on():
    return os.environ.get("MVP_BOARD_AGENTS", "") == "1"


class Refused(Exception):
    """A request the server will not take, with the status the app is answered and a line it may show."""
    def __init__(self, reason, status=400):
        super().__init__(reason)
        self.reason, self.status = reason, status


class BadForm(Exception):
    """A form the model filled that holds nothing valid (the app's own checks would throw the same)."""


def _text(v, most):
    """A non-empty string, whitespace at the ends off, cut at `most`; else None (the app's `text`)."""
    return v.strip()[:most] if isinstance(v, str) and v.strip() else None


def _clip(v):
    """One short text of a reading, as the app clips it: runs of space as one, at most CLIP characters."""
    if not isinstance(v, str):
        return None
    t = " ".join(v.split())
    if not t:
        return None
    return t if len(t) <= CLIP else t[:CLIP - 1] + "…"


# ---------- rule 8: which titles may be named ----------
def _fold(title):
    t = " ".join(str(title or "").lower().split())
    return t[:-1].rstrip() if t.endswith("…") else t


class Owned:
    """The titles of the items a person owns and may see, folded. `has(title)`: this title is one of them; a title
    the app cut short ("…") matches the start of one, when what is left is long enough to mean something."""
    HEAD = 24

    def __init__(self, titles):
        self.full, self.heads = set(), {}
        for t in titles:
            f = _fold(t)
            if f:
                self.full.add(f)
                self.heads.setdefault(f[:self.HEAD], []).append(f)

    def has(self, title):
        if not isinstance(title, str) or not title.strip():
            return False
        f = _fold(title)
        if f in self.full:
            return True
        cut = title.rstrip().endswith("…")
        return cut and len(f) >= self.HEAD and any(o.startswith(f) for o in self.heads.get(f[:self.HEAD], ()))


def owned_of(lib):
    """An Owned for a library as one person sees it (brain.names.Lib): every way a visible item's title is shown."""
    from . import history as Hm                  # reached lazily: the test fixture reloads mvp modules
    from .brain import tools as TL
    out = []
    for iid in lib.visible_ids():
        it = lib.view.items.get(iid)
        if it is None:
            continue
        line = " ".join((getattr(it, "first_line", "") or "").split())
        # every way the server names an item to the app: its first line (whole, or cut at 160 or 200), its shown title
        out += [line, line[:160], line[:200], Hm._title(it), TL.item_title(it)]
    return Owned(t for t in out if isinstance(t, str))


# ---------- the reading, as the app sends it ----------
def clean_reading(raw, owned, size=None):
    """The app's BoardReading, checked and made safe to show a model -> a new dict. Refused (400, 413) for a shape
    that is not a reading. A media's title and excerpt stay only when `owned.has(title)`; such an item carries
    `named: True`, every other media `named: False`."""
    if size is not None and size > BYTES_MOST:
        raise Refused("That is more of the board than can be read at once.", 413)
    if not isinstance(raw, dict) or not isinstance(raw.get("items"), list):
        raise Refused("The board's reading is missing.")
    if len(raw["items"]) > ITEMS_MOST:
        raise Refused("That is more of the board than can be read at once.", 413)
    items, kinds = [], {}
    for r in raw["items"]:
        if not isinstance(r, dict) or not isinstance(r.get("ref"), str) or not _REF.match(r["ref"]) \
                or r.get("kind") not in KINDS or r["ref"] in kinds:
            raise Refused("The board's reading has a thing that cannot be read.")
        one = {"ref": r["ref"], "kind": r["kind"], "by": "agent" if r.get("by") == "agent" else "user"}
        for k in ("text", "name", "query", "label"):          # the person's own words (or a helper's, by "agent")
            v = _clip(r.get(k))
            if v:
                one[k] = v
        if isinstance(r.get("holds"), int) and not isinstance(r.get("holds"), bool) and 0 <= r["holds"] <= 100000:
            one["holds"] = r["holds"]
        if r["kind"] == "media":
            src = _text(r.get("source"), 40)
            if src:
                one["source"] = src
            one["named"] = owned.has(r.get("title"))
            if one["named"]:
                one["title"] = _clip(r["title"])
                ex = _clip(r.get("excerpt"))
                if ex:
                    one["excerpt"] = ex
        kinds[one["ref"]] = one["kind"]
        items.append(one)
    for one, r in zip(items, raw["items"]):
        if isinstance(r.get("in"), str) and r["in"] in kinds and r["in"] != one["ref"]:
            one["in"] = r["in"]
    ties = []
    for t in raw.get("ties") if isinstance(raw.get("ties"), list) else []:
        if isinstance(t, dict) and t.get("from") in kinds and t.get("to") in kinds and t["from"] != t["to"]:
            tie = {"from": t["from"], "to": t["to"]}
            lab = _clip(t.get("label"))
            if lab:
                tie["label"] = lab
            if t.get("arrow") in ARROWS:
                tie["arrow"] = t["arrow"]
            ties.append(tie)
        if len(ties) >= ITEMS_MOST * 4:
            break
    groups = []
    for g in raw.get("groups") if isinstance(raw.get("groups"), list) else []:
        got = [x for x in dict.fromkeys(g if isinstance(g, list) else []) if isinstance(x, str) and x in kinds]
        if len(got) > 1:
            groups.append(got)
    focus = [x for x in dict.fromkeys(raw.get("focus") if isinstance(raw.get("focus"), list) else [])
             if isinstance(x, str) and x in kinds]
    more = raw.get("more")
    return {"board": _text(raw.get("board"), 120) or "Board", "focus": focus, "items": items, "ties": ties,
            "groups": groups[:ITEMS_MOST],
            "more": more if isinstance(more, int) and not isinstance(more, bool) and 0 <= more <= 1000000 else 0}


def clean_context(raw):
    """The router's context: the board's name and two counts. Nothing else of the board reaches the router."""
    c = raw if isinstance(raw, dict) else {}

    def count(v):
        return v if isinstance(v, int) and not isinstance(v, bool) and 0 <= v <= 1000000 else 0
    return {"board": _text(c.get("board"), 120) or "Board", "elements": count(c.get("elements")),
            "selected": count(c.get("selected"))}


def clean_prompt(v):
    t = _text(v, PROMPT_MAX)
    if not t:
        raise Refused("There is nothing to ask.")
    return t


# ---------- the three forms, checked (ports of the app's toRoute, toAnswer, toProposalForm) ----------
def to_route(form):
    if not isinstance(form, dict):
        raise BadForm("The router answered with no form.")
    for agent, key in (("search", "query"), ("ask", "question"), ("change", "request")):
        if form.get("agent") == agent:
            t = _text(form.get(key), PROMPT_MAX)
            if not t:
                raise BadForm(f"The router's form has no {key}.")
            return {"agent": agent, key: t}
    raise BadForm("The router picked no agent we have.")


def to_answer(form, reading):
    if not isinstance(form, dict):
        raise BadForm("The agent answered with nothing.")
    t = _text(form.get("text"), TEXT_MOST)
    if not t:
        raise BadForm("The agent's answer has no text.")
    known = {i["ref"] for i in reading["items"]}
    cites = [c for c in dict.fromkeys(c for c in (form.get("cites") if isinstance(form.get("cites"), list) else [])
                                      if isinstance(c, str)) if c in known]
    return {"text": t, "cites": cites[:CITES_MOST]}


def to_proposal(form, reading):
    """The steps that check out against the reading; a step that does not is left out; none left is a BadForm.
    Nothing a step can say removes anything: an unknown `do` is dropped."""
    if not isinstance(form, dict):
        raise BadForm("The agent proposed nothing.")
    kinds = {i["ref"]: i["kind"] for i in reading["items"]}

    def ref(v):
        return v if isinstance(v, str) and v in kinds else None

    def refs(v, ok=lambda kind: True):
        got = [r for r in dict.fromkeys(x for x in (v if isinstance(v, list) else []) if isinstance(x, str))
               if r in kinds and ok(kinds[r])]
        return got[:STEP_ITEMS_MOST]
    steps = []
    raw = form.get("steps") if isinstance(form.get("steps"), list) else []
    for s in raw[:STEPS_MOST * 2]:
        if not isinstance(s, dict):
            continue
        do = s.get("do")
        if do == "note":
            t = _text(s.get("text"), LIMITS["note"])
            if t:
                one = {"do": "note", "text": t}
                if ref(s.get("near")):
                    one["near"] = s["near"]
                tie_to = refs(s.get("tieTo"))[:TIE_TO_MOST]
                if tie_to:
                    one["tieTo"] = tie_to
                steps.append(one)
        elif do == "tie":
            a, b = ref(s.get("from")), ref(s.get("to"))
            if a and b and a != b:
                one = {"do": "tie", "from": a, "to": b}
                lab = _text(s.get("label"), LIMITS["label"])
                if lab:
                    one["label"] = lab
                if s.get("arrow") in ARROWS:
                    one["arrow"] = s["arrow"]
                steps.append(one)
        elif do == "frame":
            items, name = refs(s.get("items")), _text(s.get("name"), LIMITS["name"])
            if name and items:
                steps.append({"do": "frame", "name": name, "items": items})
        elif do == "collect":
            items, name = refs(s.get("items"), lambda k: k == "media"), _text(s.get("name"), LIMITS["name"])
            if name and len(items) > 1:
                steps.append({"do": "collect", "name": name, "items": items})
        elif do == "label":
            item, lab = ref(s.get("item")), _text(s.get("label"), LIMITS["label"])
            if item and lab:
                steps.append({"do": "label", "item": item, "label": lab})
        elif do == "tidy":
            items = refs(s.get("items"))
            if len(items) > 1:
                steps.append({"do": "tidy", "items": items})
        if len(steps) >= STEPS_MOST:
            break
    if not steps:
        raise BadForm("The agent's proposal had no changes it could make.")
    return {"summary": _text(form.get("summary"), LIMITS["summary"]) or "Proposed changes", "steps": steps}


def size_of(reading):
    return len(json.dumps(reading, ensure_ascii=False, separators=(",", ":")).encode())
