"""The personal context as the app defines it (the app branch's A-009), kept and changed on this server.

A port of the app's own rules, checked against them by a golden file (tests/fixtures/make_context_golden.mjs):

    apply_change      app/src/context/changes.ts   what each of the person's changes does (all of one change, or none)
    apply_proposals   app/src/context/propose.ts   the AI's changes: kept, turned into a suggestion, or dropped
    covered_lines     app/src/context/propose.ts   the AI's lines a new never-mention entry takes out
    changes_to_match  app/src/context/stores.ts    a restore, as ordinary changes
    prune_history     app/src/context/changes.ts   the history kept under the person's settings
    position_after    the `fractional-indexing` package's generateKeyBetween(last, null)

Pure: no store, no clock, no model. A key the app would leave undefined is left out, as JSON does. Lengths are
counted as the app counts them (UTF-16 units)."""
import math
import re
import unicodedata
import uuid

MAX_LINE_LENGTH = 300
MAX_INPUT_LENGTH = 20_000
MAX_NEVER_LENGTH = 200
LINE_SECTIONS = ("about", "working_toward", "right_now", "interests", "preferences")
DEFAULT_SETTINGS = {"history": {"on": True, "keepDays": 365, "maxEntries": None}, "backups": {"keepDays": 30}}
# what JavaScript's \s matches
_WS = "\t\n\x0b\x0c\r    -     　﻿"
_SPACES = re.compile(f"[{_WS}]+")
_TAIL = re.compile(f"[{_WS}]+$")
_EDGES = re.compile(f"^[{_WS}]+|[{_WS}]+$")


class ChangeError(Exception):
    """A change that cannot be made, with the reason to show."""


def empty():
    return {"lines": [], "userInput": {"markdown": "", "version": 0, "updatedAt": None}, "neverMention": [],
            "suggestions": [], "settings": read_settings(None), "seenAt": None}


def new_id(prefix):
    return f"{prefix}_{uuid.uuid4()}"


def js_len(s):
    return len(s.encode("utf-16-le", "surrogatepass")) // 2


def _one_line(value):
    return _EDGES.sub("", _SPACES.sub(" ", value))


def clean_line_text(value):
    """A line's text: one line, trimmed, within the limit."""
    if not isinstance(value, str):
        raise ChangeError("A line needs some text.")
    text = _one_line(value)
    if not text:
        raise ChangeError("A line needs some text.")
    if js_len(text) > MAX_LINE_LENGTH:
        raise ChangeError(f"A line can be at most {MAX_LINE_LENGTH} characters.")
    return text


def _clean(d):
    return {k: v for k, v in d.items() if v is not _GONE}


_GONE = object()     # a key JavaScript would leave undefined


def _line(snapshot, line_id):
    found = next((x for x in snapshot["lines"] if x["id"] == line_id), None)
    if found is None:
        raise ChangeError("That line is no longer there.")
    return found


def _replace(lines, line_id, new):
    return [new if x["id"] == line_id else x for x in lines] if new is not None else \
        [x for x in lines if x["id"] != line_id]


def _adopt(ai, new_line_id, text, at):
    """An AI line, taken over by the person: theirs from now on, with its evidence."""
    return {"id": new_line_id, "author": "person", "provenance": "stated", "replaces": ai["id"],
            "section": ai["section"], "text": text, "position": ai["position"], "projectId": ai.get("projectId"),
            "goalId": ai.get("goalId"), "themeId": ai.get("themeId"), "expiresAt": ai.get("expiresAt"),
            "evidence": ai.get("evidence") or [], "version": 1, "createdAt": at, "updatedAt": at}


def _str(v):
    return v if isinstance(v, str) else None


def _need(body, key):
    v = body.get(key)
    if not isinstance(v, str):
        raise ChangeError("That change is missing a part.")
    return v


def _apply_one(snapshot, body, at, by):
    """One change, applied -> (the context after it, what the history records)."""
    def record(**entry):
        return [dict(entry, by=by, at=at)]
    if not isinstance(body, dict):
        raise ChangeError("That change is missing a part.")
    kind = body.get("type")
    if kind == "line.add":
        ln = body.get("line") if isinstance(body.get("line"), dict) else {}
        if ln.get("section") not in LINE_SECTIONS:
            raise ChangeError("That section isn’t one lines go in.")
        lid, pos = _need(ln, "id"), _need(ln, "position")
        if any(x["id"] == lid for x in snapshot["lines"]):
            return snapshot, []
        text = clean_line_text(ln.get("text"))
        added = {"id": lid, "author": "person", "provenance": "stated", "section": ln["section"], "text": text,
                 "position": pos, "projectId": _str(ln.get("projectId")), "evidence": [], "version": 1,
                 "createdAt": at, "updatedAt": at}
        return dict(snapshot, lines=snapshot["lines"] + [added]), \
            record(op="add", lineId=lid, section=added["section"], after=text)
    if kind == "line.edit":
        before = _line(snapshot, _need(body, "id"))
        text = clean_line_text(body.get("text"))
        if text == before["text"]:
            return snapshot, []
        new = _adopt(before, _need(body, "newId"), text, at) if before["author"] == "ai" else \
            dict(before, text=text, version=before["version"] + 1, updatedAt=at)
        # a suggestion for a line that changed no longer fits it
        return dict(snapshot, lines=_replace(snapshot["lines"], before["id"], new),
                    suggestions=[s for s in snapshot["suggestions"] if before["id"] not in (s["lineId"], s.get("sameAs"))]), \
            record(op="update", lineId=new["id"], section=new["section"], before=before["text"], after=text)
    if kind == "line.confirm":
        before = _line(snapshot, _need(body, "id"))
        if before["author"] != "ai":
            return snapshot, []
        new = _adopt(before, _need(body, "newId"), before["text"], at)
        return dict(snapshot, lines=_replace(snapshot["lines"], before["id"], new)), \
            record(op="update", lineId=new["id"], section=new["section"], before=before["text"], after=new["text"])
    if kind == "line.move":
        before = _line(snapshot, _need(body, "id"))
        section = body.get("section") if body.get("section") is not None else before["section"]
        if section not in LINE_SECTIONS:
            raise ChangeError("That section isn’t one lines go in.")
        # moving doesn't make a line the person's: where it sits is theirs to choose either way
        new = dict(before, section=section, position=_need(body, "position"), version=before["version"] + 1,
                   updatedAt=at)
        return dict(snapshot, lines=_replace(snapshot["lines"], before["id"], new)), \
            (record(op="move", lineId=new["id"], section=section, before=before["section"], after=section)
             if section != before["section"] else [])
    if kind == "line.project":
        before = _line(snapshot, _need(body, "id"))
        project = _str(body.get("projectId"))
        if before.get("projectId") == project:
            return snapshot, []
        new = dict(before, projectId=project, version=before["version"] + 1, updatedAt=at)
        return dict(snapshot, lines=_replace(snapshot["lines"], before["id"], new)), \
            record(op="move", lineId=new["id"], section=new["section"], before=before.get("projectId") or "general",
                   after=project or "general")
    if kind == "line.remove":
        before = next((x for x in snapshot["lines"] if x["id"] == body.get("id")), None)
        if before is None:
            return snapshot, []
        return dict(snapshot, lines=_replace(snapshot["lines"], before["id"], None),
                    suggestions=[s for s in snapshot["suggestions"] if before["id"] not in (s["lineId"], s.get("sameAs"))]), \
            record(op="remove", lineId=before["id"], section=before["section"], before=before["text"])
    if kind == "line.restore":
        raw = body.get("line")
        if isinstance(raw, dict) and any(x["id"] == raw.get("id") for x in snapshot["lines"]):
            return snapshot, []
        restored = read_line(raw)
        if restored is None:
            raise ChangeError("That line can’t be put back.")
        return dict(snapshot, lines=snapshot["lines"] + [restored]), \
            record(op="add", lineId=restored["id"], section=restored["section"], after=restored["text"])
    if kind == "input.set":
        markdown = _TAIL.sub("", re.sub(r"\r\n?", "\n", _need(body, "markdown")))
        if js_len(markdown) > MAX_INPUT_LENGTH:
            raise ChangeError(f"User input can be at most {MAX_INPUT_LENGTH:,} characters.")
        was = snapshot["userInput"]
        if markdown == was["markdown"]:
            return snapshot, []
        return dict(snapshot, userInput={"markdown": markdown, "version": was["version"] + 1, "updatedAt": at}), \
            record(op="input", section="user_input", before=was["markdown"], after=markdown)
    if kind == "never.add":
        entry = body.get("entry") if isinstance(body.get("entry"), dict) else {}
        eid = _need(entry, "id")
        text = _one_line(_need(entry, "text"))
        if not text:
            raise ChangeError("Say what should never be mentioned.")
        if js_len(text) > MAX_NEVER_LENGTH:
            raise ChangeError(f"Keep it to {MAX_NEVER_LENGTH} characters.")
        if any(n["id"] == eid or n["text"].lower() == text.lower() for n in snapshot["neverMention"]):
            return snapshot, []
        return dict(snapshot, neverMention=snapshot["neverMention"] + [{"id": eid, "text": text, "createdAt": at}]), \
            record(op="never.add", after=text)
    if kind == "never.remove":
        before = next((n for n in snapshot["neverMention"] if n["id"] == body.get("id")), None)
        if before is None:
            return snapshot, []
        return dict(snapshot, neverMention=[n for n in snapshot["neverMention"] if n["id"] != before["id"]]), \
            record(op="never.remove", before=before["text"])
    if kind == "suggestion.accept":
        s = next((x for x in snapshot["suggestions"] if x["id"] == body.get("id")), None)
        if s is None:
            raise ChangeError("That suggestion is no longer there.")
        rest = dict(snapshot, suggestions=[x for x in snapshot["suggestions"] if x["id"] != s["id"]])
        target = next((x for x in rest["lines"] if x["id"] == s["lineId"]), None)
        if target is None:
            return rest, []
        if s.get("sameAs") and not any(x["id"] == s["sameAs"] for x in rest["lines"]):
            return rest, []          # mvp96: the line it repeated is gone, so removing this one would lose it
        if s["op"] == "remove":
            return _apply_one(rest, {"type": "line.remove", "id": target["id"]}, at, by)
        # taken by the person, so still theirs: the text changes, and the AI's evidence comes with it
        text = clean_line_text(s["text"] if s.get("text") is not None else target["text"])
        new = dict(target, text=text, evidence=list(target.get("evidence") or []) + list(s.get("evidence") or []),
                   version=target["version"] + 1, updatedAt=at)
        return dict(rest, lines=_replace(rest["lines"], target["id"], new)), \
            record(op="update", lineId=target["id"], section=target["section"], before=target["text"], after=text)
    if kind == "suggestion.dismiss":
        return dict(snapshot, suggestions=[x for x in snapshot["suggestions"] if x["id"] != body.get("id")]), []
    if kind == "settings.set":
        return dict(snapshot, settings=read_settings(body.get("settings"))), []
    if kind == "seen":
        return dict(snapshot, seenAt=at), []
    if kind == "history.clear":
        return snapshot, []       # the history isn't part of the snapshot: the store erases it
    raise ChangeError("That is not a change this server knows.")


def apply_change(snapshot, change):
    """A change made by the person: every part kept, or none (ChangeError says why).
    -> (the snapshot after it, the history entries without ids)."""
    current, history = snapshot, []
    for body in change.get("changes") or []:
        current, more = _apply_one(current, body, change.get("at"), "person")
        history += more
    return current, history


def prune_history(entries, settings, now_ms):
    """The history kept under the person's settings: newest first, within their days and count."""
    h = settings["history"]
    if not h["on"]:
        return []
    kept = entries
    if h["keepDays"] is not None:
        after = iso_of(now_ms - h["keepDays"] * 86_400_000)
        kept = [e for e in entries if e["at"] >= after]
    return kept if h["maxEntries"] is None else kept[:h["maxEntries"]]


def iso_of(ms):
    """Milliseconds -> the text JavaScript's toISOString gives."""
    from datetime import datetime, timezone
    d = datetime.fromtimestamp(ms / 1000, timezone.utc)
    return d.strftime("%Y-%m-%dT%H:%M:%S.") + f"{d.microsecond // 1000:03d}Z"


# ---------------------------------------------------------------- reading from storage or the wire
def _number(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def read_evidence(raw):
    out = []
    for e in raw if isinstance(raw, list) else []:
        if not isinstance(e, dict):
            continue
        if e.get("kind") == "integration":
            if isinstance(e.get("integration"), str) and isinstance(e.get("ref"), str):
                out.append(e)
        elif e.get("kind") in ("item", "chat", "session", "feedback") and isinstance(e.get("id"), str):
            out.append(e)
    return out


def read_line(raw):
    """A line from storage or the wire, or None: anything malformed is left out, never trusted."""
    if not isinstance(raw, dict):
        return None
    r = raw
    if not all(isinstance(r.get(k), str) for k in ("id", "text", "position", "section", "createdAt", "updatedAt")) \
            or r["section"] not in LINE_SECTIONS:
        return None
    base = {"id": r["id"], "section": r["section"], "text": r["text"], "position": r["position"],
            "projectId": _str(r.get("projectId")), "goalId": _str(r.get("goalId")), "themeId": _str(r.get("themeId")),
            "expiresAt": _str(r.get("expiresAt")), "evidence": read_evidence(r.get("evidence")),
            "version": r["version"] if _number(r.get("version")) else 1, "createdAt": r["createdAt"],
            "updatedAt": r["updatedAt"]}
    if r.get("author") == "person":
        return dict(base, author="person", provenance="stated", replaces=_str(r.get("replaces")))
    if r.get("author") != "ai":
        return None
    out = dict(base, author="ai", provenance=r["provenance"] if r.get("provenance") in ("inferred", "agent")
               else "stated")
    if _number(r.get("confidence")):
        out["confidence"] = r["confidence"]
    out["writtenBy"] = r["writtenBy"] if r.get("writtenBy") in ("task", "mcp") else "chat"
    for k in ("promptVersion", "aiRunId"):
        if isinstance(r.get(k), str):
            out[k] = r[k]
    return out


def read_settings(raw):
    d = DEFAULT_SETTINGS
    raw = raw if isinstance(raw, dict) else {}
    h = raw.get("history") if isinstance(raw.get("history"), dict) else {}
    b = raw.get("backups") if isinstance(raw.get("backups"), dict) else {}

    def days(src, key, fallback):
        if key in src and src[key] is None:
            return None
        v = src.get(key)
        if _number(v) and v >= 0 and math.isfinite(v):
            return int(math.floor(v + 0.5))
        return fallback
    keep = days(b, "keepDays", d["backups"]["keepDays"])
    return {"history": {"on": h["on"] if isinstance(h.get("on"), bool) else d["history"]["on"],
                        "keepDays": days(h, "keepDays", d["history"]["keepDays"]),
                        "maxEntries": days(h, "maxEntries", d["history"]["maxEntries"])},
            "backups": {"keepDays": keep if keep is not None else 0}}


def read_suggestion(raw):
    if not isinstance(raw, dict):
        return None
    r = raw
    if not isinstance(r.get("id"), str) or not isinstance(r.get("lineId"), str) or \
            r.get("op") not in ("update", "remove") or not isinstance(r.get("at"), str):
        return None
    out = {"id": r["id"], "lineId": r["lineId"], "op": r["op"]}
    if isinstance(r.get("text"), str):
        out["text"] = r["text"]
    if isinstance(r.get("sameAs"), str) and r["op"] == "remove":
        out["sameAs"] = r["sameAs"]      # mvp96 (W-B6): the line this one repeats; the reason it may go
        out["lineVersion"], out["sameVersion"] = r.get("lineVersion"), r.get("sameVersion")
    out.update(evidence=read_evidence(r.get("evidence")), by=r["by"] if r.get("by") in ("task", "mcp") else "chat",
               at=r["at"])
    return out


def to_snapshot(raw):
    """A context snapshot from storage."""
    if not isinstance(raw, dict):
        raise ChangeError("That isn’t a context.")
    r = raw
    inp = r.get("userInput") if isinstance(r.get("userInput"), dict) else {}
    lines = [x for x in map(read_line, r.get("lines") if isinstance(r.get("lines"), list) else []) if x]
    return {"lines": lines,
            "userInput": {"markdown": inp["markdown"] if isinstance(inp.get("markdown"), str) else "",
                          "version": inp["version"] if _number(inp.get("version")) else 0,
                          "updatedAt": _str(inp.get("updatedAt"))},
            "neverMention": [n for n in (r.get("neverMention") if isinstance(r.get("neverMention"), list) else [])
                             if isinstance(n, dict) and all(isinstance(n.get(k), str) for k in ("id", "text", "createdAt"))],
            "suggestions": _still_same(lines, [s for s in map(read_suggestion, r.get("suggestions")
                                                      if isinstance(r.get("suggestions"), list) else []) if s]),
            "settings": read_settings(r.get("settings")), "seenAt": _str(r.get("seenAt"))}


def _still_same(lines, suggestions):
    """mvp96 (W-B6): a suggestion to drop a line because another says the same holds only while both lines are as
    they were read. Whoever changed either, and by whatever path, the suggestion is gone at the next write."""
    at = {x["id"]: x["version"] for x in lines}
    return [s for s in suggestions if "sameAs" not in s
            or (at.get(s["lineId"]) == s.get("lineVersion") and at.get(s["sameAs"]) == s.get("sameVersion"))]


# ---------------------------------------------------------------- the AI's changes
def words(text):
    """Words, folded: lower case, no accents or punctuation, simple plurals made singular."""
    t = unicodedata.normalize("NFKD", text.lower())
    t = "".join(c for c in t if not "̀" <= c <= "ͯ")
    t = "".join(c if unicodedata.category(c)[0] in "LN" else " " for c in t)
    out = []
    for w in t.split(" "):
        if not w:
            continue
        n = js_len(w)
        out.append(w[:-3] + "y" if n > 3 and w.endswith("ies") else
                   w[:-1] if n > 3 and w.endswith("s") and not w.endswith("ss") else w)
    return out


def flag_never(text, entries):
    """The never-mention entries a line might be covered by: all of an entry's words appear in the line."""
    have = set(words(text))
    out = []
    for e in entries:
        want = words(e["text"])
        if want and all(w in have for w in want):
            out.append(e)
    return out


def _same(a, b):
    return " ".join(words(a)) == " ".join(words(b))


def apply_proposals(snapshot, proposals, by, at, prompt_version=None, ai_run=None, make_id=new_id):
    """Proposals applied in order, as one actor: each kept, turned into a suggestion (when it is aimed at one of the
    person's lines), or dropped with the reason. -> (snapshot, outcomes, history entries without ids)."""
    current, outcomes, history = snapshot, [], []

    def drop(p, reason):
        outcomes.append({"proposal": p, "result": "dropped", "reason": reason})
    for p in proposals:
        try:
            evidence = p.get("evidence") if isinstance(p.get("evidence"), list) else []
            if p.get("op") == "add":
                if p.get("section") not in LINE_SECTIONS:
                    drop(p, "Not a section lines go in.")
                    continue
                text = clean_line_text(p.get("text"))
                if not evidence:
                    drop(p, "No evidence.")
                    continue
                if flag_never(text, current["neverMention"]):
                    drop(p, "Covered by a never-mention entry.")
                    continue
                project = p.get("projectId")
                if any(x["section"] == p["section"] and x.get("projectId") == project and _same(x["text"], text)
                       for x in current["lines"]):
                    drop(p, "Already there.")
                    continue
                last = max((x["position"] for x in current["lines"] if x["section"] == p["section"]), default=None)
                added = {"id": make_id("ctx"), "author": "ai", "provenance": p.get("provenance")}
                if p.get("provenance") == "inferred":
                    c = p.get("confidence")
                    added["confidence"] = min(1, max(0, c if c is not None else 0.5))
                added.update(writtenBy=by, section=p["section"], text=text, position=position_after(last),
                             projectId=project, goalId=p.get("goalId"), themeId=p.get("themeId"),
                             expiresAt=p.get("expiresAt"), evidence=evidence, version=1)
                if prompt_version:
                    added["promptVersion"] = prompt_version
                if ai_run:
                    added["aiRunId"] = ai_run
                added.update(createdAt=at, updatedAt=at)
                current = dict(current, lines=current["lines"] + [added])
                history.append({"op": "add", "lineId": added["id"], "section": added["section"], "after": text,
                                "by": by, "at": at})
                outcomes.append({"proposal": p, "result": "kept", "lineId": added["id"]})
                continue
            target = next((x for x in current["lines"] if x["id"] == p.get("lineId")), None)
            if target is None:
                drop(p, "No such line.")
                continue
            if target["version"] != p.get("baseVersion"):
                drop(p, "The line changed since it was read.")
                continue
            text = clean_line_text(p.get("text")) if p.get("op") == "update" else None
            if text is not None and flag_never(text, current["neverMention"]):
                drop(p, "Covered by a never-mention entry.")
                continue
            if target["author"] == "person":
                # never changed by the AI: the person sees it, and decides
                s = {"id": make_id("sug"), "lineId": target["id"], "op": p["op"]}
                if text is not None:
                    s["text"] = text
                s.update(evidence=evidence if p["op"] == "update" else [], by=by, at=at)
                current = dict(current, suggestions=[x for x in current["suggestions"]
                                                     if x["lineId"] != target["id"]] + [s])
                outcomes.append({"proposal": p, "result": "suggested", "suggestionId": s["id"]})
                continue
            if p.get("op") == "remove":
                current = dict(current, lines=[x for x in current["lines"] if x["id"] != target["id"]])
                history.append({"op": "remove", "lineId": target["id"], "section": target["section"],
                                "before": target["text"], "by": by, "at": at})
            else:
                new = dict(target, text=text if text is not None else target["text"],
                           evidence=evidence if evidence else target.get("evidence") or [],
                           version=target["version"] + 1, updatedAt=at)
                if prompt_version:
                    new["promptVersion"] = prompt_version
                if ai_run:
                    new["aiRunId"] = ai_run
                current = dict(current, lines=[new if x["id"] == target["id"] else x for x in current["lines"]])
                history.append({"op": "update", "lineId": target["id"], "section": target["section"],
                                "before": target["text"], "after": new["text"], "by": by, "at": at})
            outcomes.append({"proposal": p, "result": "kept", "lineId": target["id"]})
        except ChangeError as e:
            drop(p, str(e))
    return current, outcomes, history


def covered_lines(snapshot, entry):
    """The AI's lines a never-mention entry covers (removed when the entry is added)."""
    return [x for x in snapshot["lines"] if x["author"] == "ai" and flag_never(x["text"], [entry])]


def changes_to_match(current, target):
    """The changes that turn `current` into `target` (a restore, kept as ordinary changes)."""
    changes = []
    want = {x["id"]: x for x in target["lines"]}
    for x in current["lines"]:
        if want.get(x["id"]) != x:
            changes.append({"type": "line.remove", "id": x["id"]})
    have = {x["id"]: x for x in current["lines"]}
    for t in target["lines"]:
        if have.get(t["id"]) != t:
            changes.append({"type": "line.restore", "line": t})
    if current["userInput"]["markdown"] != target["userInput"]["markdown"]:
        changes.append({"type": "input.set", "markdown": target["userInput"]["markdown"]})
    keep = {n["id"] for n in target["neverMention"]}
    changes += [{"type": "never.remove", "id": n["id"]} for n in current["neverMention"] if n["id"] not in keep]
    had = {n["id"] for n in current["neverMention"]}
    changes += [{"type": "never.add", "entry": {"id": n["id"], "text": n["text"]}}
                for n in target["neverMention"] if n["id"] not in had]
    return changes


# ---------------------------------------------------------------- where a new line sits
_DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"


def _int_len(head):
    if "a" <= head <= "z":
        return ord(head) - ord("a") + 2
    if "A" <= head <= "Z":
        return ord("Z") - ord(head) + 2
    raise ValueError(head)


def _midpoint_after(a):
    """The key part halfway between `a` and the end."""
    digit = _DIGITS.index(a[0]) if a else 0
    if 62 - digit > 1:
        return _DIGITS[int(math.floor(0.5 * (digit + 62) + 0.5))]
    return _DIGITS[digit] + _midpoint_after(a[1:])


def position_after(last):
    """A position after `last` (None: the first), as the app's fractional index makes it. A position this code cannot
    read (not one the app made) is followed by itself plus a middle digit, which still sorts after it."""
    if last is None:
        return "a0"
    try:
        n = _int_len(last[0])
        ia, fa = last[:n], last[n:]
        if len(ia) != n or any(c not in _DIGITS for c in last):
            raise ValueError(last)
        head, digs = ia[0], list(ia[1:])
        carry = True
        for i in range(len(digs) - 1, -1, -1):
            d = _DIGITS.index(digs[i]) + 1
            if d == 62:
                digs[i] = "0"
            else:
                digs[i] = _DIGITS[d]
                carry = False
                break
        if not carry:
            return head + "".join(digs)
        if head == "Z":
            return "a0"
        if head == "z":
            return ia + _midpoint_after(fa)
        nxt = chr(ord(head) + 1)
        if nxt > "a":
            digs.append("0")
        else:
            digs.pop()
        return nxt + "".join(digs)
    except (ValueError, IndexError):
        return last + "V"
