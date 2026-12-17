"""What each change to a person's projects and chats does: a port of the app's own reducer
(app/src/workspace/changes.ts on the branch claude/adoring-mendel-0juis3), checked against it by replaying the
app's own results (tests/test_brain_r62_appstore.py, goldens made by running that file under node).

A snapshot is {"projects": [...], "chats": [...], "context": [...]}; the lists' order is the person's order.
`apply_change` leaves the snapshot it was given as it was. A change comes from outside: every field is checked."""
import math
import re

MAX_NAME, MAX_DESCRIPTION, MAX_INSTRUCTIONS, MAX_CONTEXT_TEXT = 200, 500, 20_000, 200_000
ID = re.compile(r"^[A-Za-z0-9_-]{1,80}$")
EMPTY = {"projects": [], "chats": [], "context": []}
KINDS = ("file", "text", "folder")
FLAGS = ("rule", "board")
_WS = re.compile(r"\s+")


class ChangeError(Exception):
    """A change that cannot be made, with the reason to show."""


def _str(v):
    return v if isinstance(v, str) else ""


def _id(v, what="record"):
    if not isinstance(v, str) or not ID.match(v):
        raise ChangeError(f"That {what} has no usable id.")
    return v


def clean_name(value, what):
    name = _WS.sub(" ", _str(value)).strip()
    if not name:
        raise ChangeError(f"A {what} needs a name.")
    return name[:MAX_NAME]


def clean_description(value):
    return _WS.sub(" ", _str(value)).strip()[:MAX_DESCRIPTION]


def clean_instructions(value):
    return _str(value).strip()[:MAX_INSTRUCTIONS]


def _project(snap, pid):
    for p in snap["projects"]:
        if p["id"] == pid:
            return p
    raise ChangeError("That project is no longer there.")


def _chat(snap, cid):
    for c in snap["chats"]:
        if c["id"] == cid:
            return c
    raise ChangeError("That chat is no longer there.")


def _parent(snap, pid):
    return _project(snap, pid)["id"] if pid else None


def _within(snap, pid, ancestor):
    at, hops = pid, 0
    while at and hops <= len(snap["projects"]):
        if at == ancestor:
            return True
        at = next((p.get("parentId") for p in snap["projects"] if p["id"] == at), None)
        hops += 1
    return False


def _upd_project(snap, pid, **fields):
    return dict(snap, projects=[dict(p, **fields) if p["id"] == pid else p for p in snap["projects"]])


def _upd_chat(snap, cid, **fields):
    return dict(snap, chats=[dict(c, **fields) if c["id"] == cid else c for c in snap["chats"]])


def _round(x):
    """JavaScript's Math.round: a half goes up."""
    return int(math.floor(float(x) + 0.5)) if isinstance(x, (int, float)) and not isinstance(x, bool) and x == x else 0


def apply_change(snap, change):
    if not isinstance(change, dict) or not isinstance(change.get("type"), str):
        raise ChangeError("That is not a change this server knows.")
    at = change.get("at")
    if not isinstance(at, str) or not at or len(at) > 40:
        raise ChangeError("That change has no time.")
    kind = change["type"]
    if kind == "project.create":
        pr = change.get("project") if isinstance(change.get("project"), dict) else {}
        pid = _id(pr.get("id"), "project")
        if any(p["id"] == pid for p in snap["projects"]):
            raise ChangeError("That project already exists.")
        rec = {"id": pid, "name": clean_name(pr.get("name"), "project"),
               "description": clean_description(pr.get("description")),
               "instructions": clean_instructions(pr.get("instructions")),
               "parentId": _parent(snap, pr.get("parentId")), "pinned": pr.get("pinned") is True,
               "archivedAt": None, "useAccountMemory": True, "createdAt": at, "updatedAt": at}
        return dict(snap, projects=snap["projects"] + [rec])
    if kind == "project.rename":
        _project(snap, change.get("id"))
        return _upd_project(snap, change["id"], name=clean_name(change.get("name"), "project"), updatedAt=at)
    if kind == "project.describe":
        _project(snap, change.get("id"))
        return _upd_project(snap, change["id"], description=clean_description(change.get("description")), updatedAt=at)
    if kind == "project.pin":
        p = _project(snap, change.get("id"))
        pinned = change.get("pinned") is True
        nxt = _upd_project(snap, change["id"], pinned=pinned, updatedAt=at)
        if not pinned or p["pinned"]:
            return nxt
        moved = next(x for x in nxt["projects"] if x["id"] == change["id"])   # newly pinned: last among them
        return dict(nxt, projects=[x for x in nxt["projects"] if x["id"] != change["id"]] + [moved])
    if kind == "project.reorder":
        ids = change.get("ids")
        if not isinstance(ids, list) or len(set(map(str, ids))) != len(ids):
            raise ChangeError("A project is named twice.")
        named = [_project(snap, i) for i in ids]
        it = iter(named)
        want = set(ids)
        return dict(snap, projects=[next(it) if p["id"] in want else p for p in snap["projects"]])
    if kind == "project.archive":
        p = _project(snap, change.get("id"))
        archived = change.get("archived") is True
        if archived == (p["archivedAt"] is not None):
            return snap
        return _upd_project(snap, change["id"], archivedAt=at if archived else None, updatedAt=at)
    if kind == "project.instruct":
        _project(snap, change.get("id"))
        return _upd_project(snap, change["id"], instructions=clean_instructions(change.get("instructions")), updatedAt=at)
    if kind == "project.accountMemory":
        _project(snap, change.get("id"))
        return _upd_project(snap, change["id"], useAccountMemory=change.get("on") is True, updatedAt=at)
    if kind == "context.add":
        pid = _project(snap, change.get("projectId"))["id"]
        ids = {c["id"] for c in snap["context"]}
        folders = {c["id"] for c in snap["context"] if c["projectId"] == pid and c["kind"] == "folder"}
        added = []
        items = change.get("items")
        for item in items if isinstance(items, list) else []:
            if not isinstance(item, dict) or item.get("kind") not in KINDS:
                raise ChangeError("That is not something a context can hold.")
            iid = _id(item.get("id"), "context item")
            if iid in ids:
                raise ChangeError("That’s already in the context.")
            parent = item.get("parentId") or None
            if parent and parent not in folders:
                raise ChangeError("That folder is no longer there.")
            k = item["kind"]
            row = {"id": iid, "projectId": pid, "parentId": parent, "kind": k,
                   "name": clean_name(item.get("name"), "folder" if k == "folder" else "text" if k == "text" else "file"),
                   "size": 0 if k == "folder" else max(0, _round(item.get("size")))}
            if isinstance(item.get("mime"), str) and item["mime"]:
                row["mime"] = item["mime"][:200]
            if isinstance(item.get("text"), str) and k != "folder":
                row["text"] = item["text"][:MAX_CONTEXT_TEXT]
            row["createdAt"] = at
            added.append(row)
            ids.add(iid)
            if k == "folder":
                folders.add(iid)
        return dict(_upd_project(snap, pid, updatedAt=at), context=snap["context"] + added)
    if kind == "context.remove":
        pid = _project(snap, change.get("projectId"))["id"]
        gone = {i for i in (change.get("ids") if isinstance(change.get("ids"), list) else []) if isinstance(i, str)}
        grew = True
        while grew:   # a folder goes with everything in it
            grew = False
            for c in snap["context"]:
                if c["id"] not in gone and c.get("parentId") and c["parentId"] in gone:
                    gone.add(c["id"])
                    grew = True
        return dict(_upd_project(snap, pid, updatedAt=at),
                    context=[c for c in snap["context"] if not (c["projectId"] == pid and c["id"] in gone)])
    if kind == "project.move":
        _project(snap, change.get("id"))
        parent = _parent(snap, change.get("parentId"))
        if _within(snap, parent, change["id"]):
            raise ChangeError("A project can’t go inside itself.")
        return _upd_project(snap, change["id"], parentId=parent, updatedAt=at)
    if kind == "project.delete":
        gone = _project(snap, change.get("id"))
        up = gone.get("parentId")
        chats = ([c for c in snap["chats"] if c.get("projectId") != gone["id"]] if change.get("chats") == "delete"
                 else [dict(c, projectId=up, updatedAt=at) if c.get("projectId") == gone["id"] else c
                       for c in snap["chats"]])
        return {"context": [c for c in snap["context"] if c["projectId"] != gone["id"]],
                "projects": [dict(p, parentId=up, updatedAt=at) if p.get("parentId") == gone["id"] else p
                             for p in snap["projects"] if p["id"] != gone["id"]],
                "chats": chats}
    if kind == "chat.create":
        ch = change.get("chat") if isinstance(change.get("chat"), dict) else {}
        cid = _id(ch.get("id"), "chat")
        if any(c["id"] == cid for c in snap["chats"]):
            raise ChangeError("That chat already exists.")
        # mvp74 (A-040): a board's record is kept as one (its name and project); what is on it is saved whole,
        # at regular points, through the boards' own address (service.board_put), never change by change
        kind = ch.get("kind") if ch.get("kind") in ("scroll", "board") else None
        rec = {"id": cid, "title": clean_name(ch.get("title"), {"scroll": "scroll session", "board": "board"}
                                              .get(kind, "chat")),
               "projectId": _parent(snap, ch.get("projectId")), "createdAt": at, "updatedAt": at}
        if kind:
            rec["kind"] = kind
        return dict(snap, chats=snap["chats"] + [rec])
    if kind == "chat.rename":
        _chat(snap, change.get("id"))
        return _upd_chat(snap, change["id"], title=clean_name(change.get("title"), "chat"), updatedAt=at)
    if kind == "chat.move":
        _chat(snap, change.get("id"))
        return _upd_chat(snap, change["id"], projectId=_parent(snap, change.get("projectId")), updatedAt=at)
    if kind == "chat.delete":
        _chat(snap, change.get("id"))
        return dict(snap, chats=[c for c in snap["chats"] if c["id"] != change["id"]])
    raise ChangeError("That is not a change this server knows.")


def removed(before, after):
    """What a change took away: {"chats": [ids], "context": [ids]} (their turns, state and files go with them)."""
    return {k: sorted({r["id"] for r in before[k]} - {r["id"] for r in after[k]}) for k in ("chats", "context")}
