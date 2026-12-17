"""PROTOTYPE ONLY - mvp72 (step 6; A-038, Proposed): sessions ESTIMATED from an export's own times.

An export says when each thing was watched, never for how long. So a session here is a guess, and is marked as one
everywhere: `estimated: true`, a `basis` in plain words, and `source: "imported"` (the app shows "~" before the
duration and an "imported" chip). It is never mixed with a session the app measured itself.

What is STORED (a derived file in the library's folder, rebuilt by build(); removed with the library):
    each session's id, its start, and its events: the item's id, the seconds after the start, the kind of act.
    A friend's post is an event with no item id (rule 8: counts only).
What is NOT stored: minutes, titles, lengths. A video's length comes from the YouTube API and is kept 30 days
(lengths.py), so the minutes are worked out each time a session is served, from the lengths held that day.

How the minutes are worked out (PARAMS below; the app's Tracker uses the same gap and the same per-kind minutes):
  - events closer than 30 minutes are one session;
  - a video that is followed by another event counts for its length, or until that next event if that is sooner
    (a video left half-way is counted half-way);
  - a like or a save of the same video is not a "next event": it does not cut the video short;
  - the last video of a session has nothing after it: when the next session began before the video would have
    ended, it counts until then; otherwise half its length, at most 20 minutes;
  - a video of unknown length, a reel, a post: the per-kind minutes (video 7, reel 0.4, post 0.15);
  - Instagram: an export lists every like and save but often not every reel seen. The reels seen are estimated from
    the likes and saves by the person's own rate of acting (acts per reel seen, from the export when it lists at
    least 200 reels seen; only the acts inside the period the seen list covers are counted, since an export's
    seen list is often a recent window and its likes are of all time), else an assumed 1 act per 20 seen. The
    reels this adds have no items, only minutes.
"""
import hashlib
import json
import re
import os
import threading
import time
from datetime import datetime, timezone

VERSION = "sessions-v1"
SEEN = ("watch", "view")
ACTS = ("like", "save", "collection", "share_self", "share_friend")
PARAMS = {"gap_minutes": 30, "kind_minutes": {"video": 7, "reel": 0.4, "post": 0.15, "article": 4},
          "last_share": 0.5, "last_cap_minutes": 20, "act_rate_default": 0.05, "act_rate_min_seen": 200,
          "act_rate_bounds": [0.005, 0.5]}
PAGE, PAGE_MOST, ITEMS_MOST = 20, 50, 200
_LOCK = threading.Lock()
_CACHE = {}


def folder(lib):
    return os.path.join(os.path.abspath(lib), VERSION)


def _epoch(at):
    try:
        d = datetime.fromisoformat(str(at).replace("Z", "+00:00"))
    except ValueError:
        return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=timezone.utc)
    return d.timestamp()


def events(view):
    """Every dated act of the export, oldest first: (epoch, item id or None for a friend's post, kind, platform,
    media kind). The same act of the same item in the same second counts once."""
    out, seen = [], set()
    path = os.path.join(view.lib, "corpus", "interactions.jsonl")
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            for line in f:
                try:
                    r = json.loads(line)
                except ValueError:
                    continue
                it = view.items.get(r.get("item_id"))
                k = r.get("kind")
                t = _epoch(r.get("at")) if r.get("at") else None
                if it is None or t is None or k not in SEEN + ACTS:
                    continue
                key = (it.id, k, int(t))
                if key not in seen:
                    seen.add(key)
                    out.append((t, it.id, k, it.platform, it.media))
    for fid, k, at, platform, media in view.friend_events:
        t = _epoch(at)
        key = (fid, k, int(t or 0))
        if t is not None and k in SEEN + ACTS and key not in seen:
            seen.add(key)
            out.append((t, None, k, platform, media))
    out.sort(key=lambda e: (e[0], e[1] or ""))
    return out


def act_rate(evs):
    """Acts per Instagram item seen: the person's own, when the export lists enough of what they saw."""
    times = [e[0] for e in evs if e[3] == "instagram" and e[2] in SEEN]
    seen = len(times)
    # only the acts made while the export was also listing what was seen: likes are kept for all time, the seen
    # list often for a recent window, and all-time likes over a window's views would be no rate at all
    acts = sum(1 for e in evs if e[3] == "instagram" and e[2] in ACTS and times and times[0] <= e[0] <= times[-1])
    lo, hi = PARAMS["act_rate_bounds"]
    if seen >= PARAMS["act_rate_min_seen"] and acts:
        return {"value": round(min(hi, max(lo, acts / seen)), 4), "basis": "own", "seen": seen, "acts": acts}
    return {"value": PARAMS["act_rate_default"], "basis": "assumed", "seen": seen, "acts": acts}


def build(lib, tz="UTC", view=None, log=None):
    """Groups the export's dated acts into sessions and writes them. Returns the build's numbers (counts only)."""
    from .libview import LibraryView
    view = view or LibraryView(lib)
    evs = events(view)
    gap = PARAMS["gap_minutes"] * 60
    groups, cur = [], []
    for e in evs:
        if cur and e[0] - cur[-1][0] > gap:
            groups.append(cur)
            cur = []
        cur.append(e)
    if cur:
        groups.append(cur)
    rows = []
    for g in groups:
        start = g[0][0]
        iso = datetime.fromtimestamp(start, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        sid = "imp_" + hashlib.sha1(f"{iso}|{g[0][1] or 'f'}|{g[0][2]}".encode()).hexdigest()[:12]
        rows.append({"id": sid, "startedAt": iso,
                     "events": [[e[1], int(e[0] - start), e[2], e[3], e[4]] for e in g]})
    rows.reverse()                                     # newest first, as they are served
    meta = {"version": VERSION, "processor_version": VERSION, "estimated": True, "params": PARAMS,
            "built_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "timezone": tz,
            "sessions": len(rows), "events": len(evs), "act_rate": act_rate(evs)}
    d = folder(view.lib)
    os.makedirs(d, exist_ok=True)
    tmp = os.path.join(d, "sessions.jsonl.tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r) + "\n")
    os.replace(tmp, os.path.join(d, "sessions.jsonl"))
    with open(os.path.join(d, "meta.json.tmp"), "w", encoding="utf-8") as f:
        json.dump(meta, f)
    os.replace(os.path.join(d, "meta.json.tmp"), os.path.join(d, "meta.json"))
    with _LOCK:
        _CACHE.pop(os.path.abspath(view.lib), None)
    if log:
        log(json.dumps({k: meta[k] for k in ("sessions", "events", "act_rate")}))
    return meta


def off_of(store, handle):
    """mvp90 (app-branch P-B7): the platforms whose history this person switched off."""
    return frozenset(store.get_state(f"history_off:{handle}") or [])


def load(lib, off=None):
    """-> (rows newest first, meta) of the library's build, or ([], None) when there is none. `off`: platforms
    whose history is switched off: their events are left out, and a session with nothing left is not there."""
    if off:
        rows, meta = load(lib)
        kept = [dict(r, events=[e for e in r["events"] if e[3] not in off]) for r in rows]
        return [r for r in kept if r["events"]], meta
    lib = os.path.abspath(lib)
    path = os.path.join(folder(lib), "sessions.jsonl")
    try:
        stamp = os.stat(path).st_mtime_ns
    except OSError:
        return [], None
    with _LOCK:
        hit = _CACHE.get(lib)
        if hit and hit[0] == stamp:
            return hit[1], hit[2]
    rows = []
    with open(path, encoding="utf-8") as f:
        for line in f:
            try:
                rows.append(json.loads(line))
            except ValueError:
                continue
    try:
        with open(os.path.join(folder(lib), "meta.json"), encoding="utf-8") as f:
            meta = json.load(f)
    except (OSError, ValueError):
        meta = None
    if not meta or meta.get("version") != VERSION:
        return [], None
    with _LOCK:
        _CACHE[lib] = (stamp, rows, meta)
    return rows, meta


def _clock(seconds):
    s = int(round(seconds))
    h, m, sec = s // 3600, s % 3600 // 60, s % 60
    return f"{h}:{m:02d}:{sec:02d}" if h else f"{m}:{sec:02d}"


def estimate(row, length_of, rate, until=None):
    """The minutes of one stored session, worked out now. `length_of(item id)` -> seconds or None (today's lengths).
    `until`: the seconds from this session's start to the start of the next one, when there is one.
    -> {"minutes", "basis", "per": [(seconds counted, length or None, progress or None) per event]}."""
    km = PARAMS["kind_minutes"]
    evs = row["events"]
    per, listed, known, guessed, to_next = [], 0.0, 0, 0, False
    ig_seen = ig_acts = ig_alone = 0
    acted = set()
    seen_here = {e[0] for e in evs if e[0] is not None and e[2] in SEEN}
    for k, (item, off, kind, platform, media) in enumerate(evs):
        default = km.get(media if media in km else ("video" if platform == "youtube" else "post"), km["post"]) * 60
        # the next thing they did that ends this one: something else seen, or an act on another item (a like of
        # this same video a minute in does not mean they left it)
        nxt = next((e[1] - off for e in evs[k + 1:] if e[2] in SEEN or e[0] != item or e[0] is None), None)
        if platform == "instagram":
            ig_seen += kind in SEEN
            # a like or save of something the export does not also list as seen is itself one thing seen
            alone = kind in ACTS and (item is None or (item not in acted and item not in seen_here))
            if kind in ACTS and item is not None:
                acted.add(item)
            ig_acts += kind in ACTS
            ig_alone += alone
            secs = default if kind in SEEN or alone else 0.0
            per.append((secs, None, None))
            listed += secs
            continue
        if kind not in SEEN:                           # a like on YouTube: no time of its own
            per.append((0.0, None, None))
            continue
        length = length_of(item) if item else None
        if length:
            known += 1
            if nxt is not None:
                secs = min(length, nxt)
            elif until is not None and until - off <= length:
                secs = max(0.0, until - off)               # the next session began before it would have ended
                to_next = True
            else:
                secs = min(length * PARAMS["last_share"], PARAMS["last_cap_minutes"] * 60)
            per.append((secs, length, round(min(1.0, secs / length), 2)))
        else:
            guessed += 1
            secs = min(default, nxt) if nxt else default
            per.append((secs, None, None))
        listed += secs
    # Instagram: the reels seen behind the likes and saves, beyond those the export lists
    extra_n = max(0, int(round(ig_acts / rate["value"])) - (ig_seen + ig_alone)) if ig_acts else 0
    span = evs[-1][1] if evs else 0
    extra = max(0.0, min(extra_n * km["reel"] * 60, span + PARAMS["gap_minutes"] * 60 - listed))
    parts = ["Estimated from the times in your export."]
    if known or guessed:
        parts.append("Each video counts for its length or until the next one began; the last one "
                     + ("until your next session began." if to_next else "for half its length.")
                     + (f" {guessed} of unknown length count {km['video']:g} minutes each." if guessed else ""))
    if ig_seen or ig_acts:
        parts.append(f"A reel counts {int(km['reel'] * 60)} seconds." if extra <= 0 else
                     f"A reel counts {int(km['reel'] * 60)} seconds; about {int(extra // (km['reel'] * 60))} more "
                     f"are assumed from your likes and saves "
                     + ("at your own rate of liking." if rate["basis"] == "own" else
                        f"(1 in {int(round(1 / rate['value']))} liked)."))
    return {"minutes": round((listed + extra) / 60, 1), "basis": " ".join(parts), "per": per}


def record(row, view, visible, lengths, rate, until=None, list_private=False):
    """One stored session as the app's ScrollSessionRecord: titles and lengths resolved now, private items and
    friends' posts counted in the time but never listed. `list_private` (the person's own setting; app-branch
    H-B6): their private items are listed too, each marked `private`. A friend's post is never listed."""
    from . import lengths as L

    def length_of(item_id):
        it = view.items.get(item_id)
        return L.length_of(it, lengths)[0] if it is not None else None

    est = estimate(row, length_of, rate, until)
    items, private, friends, seen = [], 0, 0, set()
    for k, (item, _off, _kind, _platform, _media) in enumerate(row["events"]):
        if item is None:
            friends += 1
            continue
        if item in seen:
            continue
        seen.add(item)
        it = view.items.get(item)
        if it is None:
            continue
        hidden = not visible(item)
        if hidden and not list_private:
            private += 1
            continue
        url = str(it.url or "")
        if not url.lower().startswith(("https://", "http://")) or len(items) >= ITEMS_MOST:
            continue
        one = {"id": f"{row['id']}-{k}", "url": url[:2000], "title": (it.first_line or "Untitled")[:160]}
        if it.creator:
            one["source"] = str(it.creator)[:80]
        if hidden:
            one["private"] = True
        _secs, length, progress = est["per"][k]
        if length:
            one["duration"] = _clock(length)
            one["progress"] = progress
        items.append(one)
    out = {"id": row["id"], "startedAt": row["startedAt"], "source": "imported",
           "duration": {"minutes": est["minutes"], "estimated": True, "basis": est["basis"]}, "items": items}
    if private or friends:
        out["notListed"] = {"private": private, "friends": friends}
    return out


# ---------------------------------------------------------------- a session the app measured itself
ID_OK = __import__("re").compile(r"^[A-Za-z0-9_-]{1,64}$")
BODY_MOST, CHATS_MOST, KEPT_MOST = 256_000, 50, 5000


class Refused(Exception):
    def __init__(self, reason, status=400):
        super().__init__(reason)
        self.reason, self.status = reason, status


def _text(v, most):
    return v[:most] if isinstance(v, str) else None


def clean(ident, body, timed=False):
    """A ScrollSessionRecord the app sent, kept only in the shape the app defines; anything else is refused.
    `timed` (mvp78, A-043 Proposed): an item may also say when it came on screen and for how many seconds."""
    if not isinstance(body, dict) or body.get("id") != ident or not ID_OK.match(ident):
        raise Refused("That is not a session.")
    if ident.startswith("imp_"):
        raise Refused("That session was estimated from an export; it cannot be written over.", 409)
    start = _text(body.get("startedAt"), 40)
    if not start or _epoch(start) is None:
        raise Refused("A session needs the time it started.")
    out = {"id": ident, "startedAt": start, "items": []}
    items = body.get("items")
    if not isinstance(items, list) or len(items) > ITEMS_MOST * 2:
        raise Refused("A session's items are a list, of at most 400.")
    for v in items:
        if not isinstance(v, dict):
            continue
        iid, url, title = _text(v.get("id"), 120), _text(v.get("url"), 2000), _text(v.get("title"), 300)
        if not iid or not url or title is None or not url.lower().startswith(("https://", "http://")):
            continue
        one = {"id": iid, "url": url, "title": title}
        for key in ("image", "excerpt", "source", "date", "atUri", "duration", "views"):
            t = _text(v.get(key), 2000 if key == "image" else 300)
            if t is not None:
                one[key] = t
        p = v.get("progress")
        if isinstance(p, (int, float)) and not isinstance(p, bool) and 0 <= p <= 1:
            one["progress"] = p
        if timed:
            at, secs = _text(v.get("seenAt"), 40), v.get("seconds")
            if at and _epoch(at) is not None:
                one["seenAt"] = at
            if isinstance(secs, (int, float)) and not isinstance(secs, bool) and 0 <= secs <= 86_400:
                one["seconds"] = secs
        out["items"].append(one)
    if timed and isinstance(body.get("run"), str) and RUN_OK.match(body["run"]):
        out["run"] = body["run"]                     # which page load measured it (A-057)
    if timed and body.get("ended") is True:          # the app's own idle end (A-060): it says when it went still
        out["ended"] = True
        at = _text(body.get("endedAt"), 40)
        if at and _epoch(at) is not None:
            out["endedAt"] = at
    d = body.get("duration")
    if isinstance(d, dict) and isinstance(d.get("minutes"), (int, float)) and not isinstance(d.get("minutes"), bool) \
            and 0 <= d["minutes"] < 100_000:
        out["duration"] = {"minutes": d["minutes"], "estimated": d.get("estimated") is True}
        if _text(d.get("basis"), 300):
            out["duration"]["basis"] = _text(d.get("basis"), 300)
    chats = [{"id": c["id"][:120], "title": c["title"][:300]} for c in (body.get("chats") or [])[:CHATS_MOST]
             if isinstance(c, dict) and isinstance(c.get("id"), str) and c["id"] and isinstance(c.get("title"), str)] \
        if isinstance(body.get("chats"), list) else []
    if chats:
        out["chats"] = chats
    return out


def put(store, handle, ident, body):
    rec = clean(ident, body)
    if store.app_session(handle, ident) is None and store.app_sessions_count(handle) >= KEPT_MOST:
        raise Refused("Too many sessions are kept.", 409)
    store.app_session_put(handle, ident, rec["startedAt"], json.dumps(rec))
    return rec


# ---------------------------------------------------------------- mvp78 (plan B4, A-043 Proposed)
# A session the app sends runs until its items have not changed for the gap the estimated sessions use (30 minutes),
# by this server's clock; then it ends, once, and its items stay as they were. A chat can be tied to any session,
# measured or estimated. Off unless MVP_SESSIONS_LIVE=1: without it a PUT is kept as before (A-038).
def live():
    return os.environ.get("MVP_SESSIONS_LIVE") == "1"


def _now():
    return time.time()


def _iso(t):
    return datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def end_due(store, handle=None):
    """Ends every running session that has been still for the gap. -> [{"handle", "id", "active_at"}] of those
    that ended in this call; the store never returns one twice, whoever asks (the tick, a page, the stream)."""
    return store.app_sessions_end(_now() - PARAMS["gap_minutes"] * 60, handle)


def _resolve(kept, handle, ident, items):
    """Each item the app sent, read against the searches this server kept for the same scroll session: where the
    link is one it showed, the title and source are this server's own, and the item it stands for is noted.
    -> (items, {the app's item id: this server's key for the item})."""
    from .channels.app import card_key
    shown = {}
    for row in (kept.store.rows(handle, "scroll_search", ident) if kept is not None else []):
        srcs = (row.get("server") or {}).get("srcs") or {}
        for it in row.get("items") or []:
            shown.setdefault(str(it.get("url") or "").rstrip("/"), (it, srcs.get(it.get("id")) or {}))
    out, known = [], {}
    for one in items:
        hit = shown.get(one["url"].rstrip("/"))
        if hit:
            it, src = hit
            one = dict(one, title=str(it.get("title") or one["title"])[:300])
            if it.get("source"):
                one["source"] = str(it["source"])[:300]
            key = card_key(src)
            if key:
                known[one["id"]] = key
        out.append(one)
    return out, known


def fold_replays(items):
    """A video seen twice in one session is one item, marked as replayed (A-043, the founder's answer of 3 Dec).
    The same link again folds into the first: `replays` counts the further times, its seconds add up, and the
    furthest progress is kept."""
    out, at = [], {}
    for one in items:
        key = one["url"].rstrip("/")
        k = at.get(key)
        if k is None:
            at[key] = len(out)
            out.append(dict(one))
            continue
        had = out[k]
        had["replays"] = int(had.get("replays") or 0) + 1 + int(one.get("replays") or 0)
        if "seconds" in one:
            had["seconds"] = min(86_400, (had.get("seconds") or 0) + one["seconds"])
        if "progress" in one:
            had["progress"] = max(had.get("progress") or 0, one["progress"])
    return out


def kind_of_url(url):
    """The kind of thing a link is, for the flat figure only: video, reel, post or article."""
    u = url.lower()
    if "/shorts/" in u or "/reel/" in u or "/reels/" in u:
        return "reel"
    if "youtube.com/" in u or "youtu.be/" in u:
        return "video"
    if "instagram.com/" in u:
        return "post"
    return "article"


FLAT_BASIS = "Estimated at a flat figure for each kind of thing: " + ", ".join(
    f"{k} {v:g} min" for k, v in PARAMS["kind_minutes"].items())


def flat_duration(items):
    """The minutes of a session the app scrolled, by the flat figure a kind (A-046, the founder's answer of
    3 Dec): what the Tracker's own reference uses. A replay counts again. Always marked as an estimate, with the
    figures, so the session's screen can show them."""
    km = PARAMS["kind_minutes"]
    mins = sum(km[kind_of_url(i["url"])] * (1 + int(i.get("replays") or 0)) for i in items)
    return {"minutes": round(mins, 1), "estimated": True, "basis": FLAT_BASIS, "figures": dict(km)}


MEASURED_BASIS = ("Measured in the app: the time each thing was on screen while the app was in front. "
                  "Time away from the scroll, in another tab or in another window is not counted.")
RUN_OK = re.compile(r"^[A-Za-z0-9_-]{1,40}$")
RUNS_MOST = 12


def measured_duration(items):
    """The minutes of a session the app timed (A-057): the seconds each item was on screen and in focus, added
    up. None when an item has no seconds of its own: that session is counted by the flat figure instead."""
    if not items or any(not isinstance(i.get("seconds"), (int, float)) for i in items):
        return None
    return {"minutes": round(sum(i["seconds"] for i in items) / 60, 1), "estimated": False, "basis": MEASURED_BASIS}


def duration_of(items):
    return measured_duration(items) or flat_duration(items)


def end_now(store, handle, sid):
    """The app ends a session itself (the person closed the scroll). Once: a second call changes nothing."""
    if not ID_OK.match(sid or "") or sid.startswith("imp_") or store.app_session(handle, sid) is None:
        raise Refused("That session is not in your history.", 404)
    return store.app_session_end_one(handle, sid, _now())


def _same(a, b):
    return [(i["id"], i["url"]) for i in a] == [(i["id"], i["url"]) for i in b]


def grown(was, rec, ends=False):
    """A running session only grows. The app measures in the page, so a reload or a second tab sends a record
    that starts again: what was kept before stays, the earlier start stands, and an item seen on both sides keeps
    its first time and its longer count."""
    had = {i["url"].rstrip("/"): i for i in was.get("items") or []}
    now = {i["url"].rstrip("/") for i in rec["items"]}
    items = [i for i in was.get("items") or [] if i["url"].rstrip("/") not in now]
    for one in rec["items"]:
        old = had.get(one["url"].rstrip("/"))
        if old:
            one = dict(one)
            for k in ("progress", "replays"):
                if k in old or k in one:
                    one[k] = max(old.get(k) or 0, one.get(k) or 0)
            if "seconds" in old or "seconds" in one:
                # each page load counts from nothing: the longest count of each load, added up (A-057)
                by = dict(old.get("by") or {"": old.get("seconds") or 0})
                run = rec.get("run") or ""
                if run not in by and len(by) >= RUNS_MOST:
                    run = min(by, key=by.get)
                # an ending record says what counted: the idle minutes it had sent before are taken back (A-060)
                by[run] = (one.get("seconds") or 0) if ends else max(by.get(run) or 0, one.get("seconds") or 0)
                one["by"], one["seconds"] = by, min(86_400, round(sum(by.values()), 1))
            if old.get("seenAt") and (not one.get("seenAt") or old["seenAt"] < one["seenAt"]):
                one["seenAt"] = old["seenAt"]
        items.append(one)
    out = dict(rec, items=items[-ITEMS_MOST * 2:])
    a, b = _when(was.get("startedAt")), _when(rec["startedAt"])
    if a is not None and b is not None and a < b:
        out["startedAt"] = was["startedAt"]
        d = rec.get("duration")
        if d and not d.get("estimated"):
            mins = round(d["minutes"] + (b - a).total_seconds() / 60, 1)
            out["duration"] = dict(d, minutes=max(mins, ((was.get("duration") or {}).get("minutes") or 0)))
    return out


def _when(text):
    try:
        t = datetime.fromisoformat(str(text).replace("Z", "+00:00"))
    except ValueError:
        return None
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


IDLE_MINUTES = 5          # A-060: the app ends a session after this long with nothing done and nothing playing
PART = re.compile(r"^(.+)_p([2-9]|[1-9][0-9])$")


def scroll_of(kept, handle, ident):
    """The scroll session a record belongs to. A scroll that went idle and was picked up again is kept as a new
    session, `<scroll id>_p2` and so on (A-060); what the server showed in that scroll is still its own."""
    m = PART.match(ident)
    if not m or kept is None:
        return ident
    rec = kept.store.get(handle, "chat", m.group(1))
    return m.group(1) if rec is not None and rec.get("kind") == "scroll" else ident


def put_live(store, kept, handle, ident, body):
    """A session the app measured, sent for the first time or again as it grows. Refused once it has ended and the
    items differ. The chats it names are tied where they are the person's own."""
    if kept is not None and kept.is_chat(handle, ident):
        raise Refused("That id is a chat's, not a scroll session's.")
    rec = clean(ident, body, timed=True)
    rec["items"] = [dict(i, by={rec.get("run") or "": i["seconds"]}) if "seconds" in i else i
                    for i in fold_replays(rec["items"])]          # the seconds of this page load (A-057)
    asked = rec.pop("chats", [])
    ends, ends_at = rec.pop("ended", False), rec.pop("endedAt", None)
    end_due(store, handle)
    old, st = store.app_session(handle, ident), store.app_session_state(handle, ident)
    was = json.loads(old["record"]) if old else None
    if was is None and store.app_sessions_count(handle) >= KEPT_MOST:
        raise Refused("Too many sessions are kept.", 409)
    if was is not None and st is not None and st["ended_at"] is not None:
        if rec["startedAt"] != was["startedAt"] or not _same(rec["items"], was["items"]):
            raise Refused("That session has ended. Its items stay as they were.", 409)
    else:
        if was is not None:
            rec = grown(was, rec, ends)
        rec["items"], known = _resolve(kept, handle, scroll_of(kept, handle, ident), rec["items"])
        moved = was is None or rec["items"] != was.get("items")
        if moved or st is None:                     # the row and this server's notes on it, in one step
            store.app_session_active(handle, ident, _now(), json.dumps(known), rec["startedAt"], json.dumps(rec))
        elif rec != was:
            store.app_session_put(handle, ident, rec["startedAt"], json.dumps(rec))
    for c in asked:
        try:
            tie(store, kept, {"handle": handle}, ident, c["id"])
        except Refused:
            pass                                    # a chat that is not theirs is not tied; the session is still kept
    if ends:
        # it ended when it went still, not five minutes later: never before it began, never after now
        at = min(_now(), max(_epoch(rec["startedAt"]), _epoch(ends_at) if ends_at else _now()))
        store.app_session_end_one(handle, ident, at, exact=True)
    return one(None, {"handle": handle}, ident, kept, store=store)


def _start_of(store, person, sid):
    """When the session began, measured or estimated; None: there is none with that id."""
    if not ID_OK.match(sid or ""):
        return None
    if sid.startswith("imp_"):
        rows, _meta = load(person["library"], off_of(store, person["handle"])) if person.get("library") \
            else ([], None)
        return next((r["startedAt"] for r in rows if r["id"] == sid), None)
    row = store.app_session(person["handle"], sid)
    return row["started_at"] if row else None


def tie(store, kept, person, sid, chat):
    h = person["handle"]
    start = _start_of(store, person, sid)
    if start is None:
        raise Refused("That session is not in your history.", 404)
    if kept is None or not kept.is_chat(h, chat) or kept.store.get(h, "chat", chat) is None:
        raise Refused("That chat is not in your workspace.", 404)
    have = store.session_chats(h, sid)
    if not any(r["chat_id"] == chat for r in have):
        if len(have) >= CHATS_MOST:
            raise Refused("That session holds no more chats.", 409)
        store.session_chat_put(h, sid, chat, start)


def untie(store, person, sid, chat):
    if not store.session_chat_delete(person["handle"], sid, chat):
        raise Refused("That chat is not tied to that session.", 404)


def _spans(rows):
    return [(_epoch(r["startedAt"]) or 0.0, (r["events"][-1][1] if r.get("events") else 0), r["id"]) for r in rows]


def chats_of(store, kept, handle, rows=()):
    """-> {session id: [{"id", "title"}]}: the chats tied to each session, titled as the workspace titles them now.
    A tie to an estimated session whose id a rebuild changed follows the session that holds its start."""
    ids = {r["id"] for r in rows}
    spans = None
    out = {}
    for r in store.session_chats(handle):
        sid = r["session_id"]
        if sid.startswith("imp_") and sid not in ids:
            spans = _spans(rows) if spans is None else spans
            t = _epoch(r["started_at"]) or 0.0
            sid = next((i for a, n, i in spans if a <= t <= a + n), None)
            if sid is None:
                continue                            # kept, and shown again if a later build brings the session back
            store.session_chat_move(handle, r["session_id"], r["chat_id"], sid)   # so it can be let go by this id
        rec = kept.store.get(handle, "chat", r["chat_id"]) if kept is not None else None
        if rec is None:
            continue
        mine = out.setdefault(sid, [])
        if all(c["id"] != r["chat_id"] for c in mine):
            mine.append({"id": r["chat_id"], "title": str(rec.get("title") or "")[:300]})
    return out


def served(rec):
    """A kept session as the app is sent it: without this server's notes of which page load counted what."""
    out = dict(rec, source="app")
    out.pop("run", None)
    out["items"] = [{k: v for k, v in i.items() if k != "by"} for i in out.get("items") or []]
    return out


def _measured(rec, st, chats):
    out = served(rec)
    out.pop("chats", None)
    out["duration"] = duration_of(out["items"])     # timed by the app (A-057), or the flat figure a kind (A-046)
    if st is not None and st["ended_at"] is not None:
        out["status"], out["endedAt"] = "ended", _iso(st["ended_at"])
    else:
        out["status"] = "running"
    if chats:
        out["chats"] = chats
    return out


def one(bot, person, sid, kept, store=None):
    """One session as the app is sent it while MVP_SESSIONS_LIVE is on; None: there is none."""
    store, h = store or bot.store, person["handle"]
    if sid.startswith("imp_"):
        from . import lengths as L
        from .brain import names as N
        rows, meta = load(person["library"], off_of(store, h)) if person.get("library") else ([], None)
        k = next((k for k, r in enumerate(rows) if r["id"] == sid), None)
        if k is None:
            return None
        lib = N.Lib(bot, person)
        after = _epoch(rows[k - 1]["startedAt"]) - _epoch(rows[k]["startedAt"]) if k else None
        from . import appsettings as AS
        rec = record(rows[k], lib.view, lib.is_visible, L.load(), meta["act_rate"], after,
                     AS.get(store, h, "listPrivate"))
        chats = chats_of(store, kept, h, rows).get(sid)
        return dict(rec, chats=chats) if chats else rec
    row = store.app_session(h, sid)
    try:
        rec = json.loads(row["record"]) if row else None
    except ValueError:
        rec = None
    if rec is None:
        return None
    return _measured(rec, store.app_session_state(h, sid), chats_of(store, kept, h).get(sid))


def delete(store, handle, sid):
    if sid.startswith("imp_"):
        raise Refused("That session was estimated from an export; it goes when the import does.", 409)
    if not ID_OK.match(sid) or not store.app_session_delete(handle, sid):
        raise Refused("That session is not in your history.", 404)
    # mvp92 (app-branch H-B4): a measured session's digest goes with it
    who = store.person(handle)
    if who and who.get("library"):
        from . import sessiondigest as SD
        try:
            os.remove(SD._path(who["library"], sid))
        except (OSError, SD.NoSession):
            pass


# ---------------------------------------------------------------- mvp88 (app-branch H-B7): one scroll, listed once
FOLD_GAP = 600        # seconds either side of a measured session in which an estimated one may be the same scroll
FOLD_SHARE = 0.5      # the share of the estimated session's own items the measured one must show
FOLD_OPEN = 3600      # how long a measured session with no end is taken to last


def _link_key(url):
    u = str(url or "").split("#")[0].rstrip("/").lower()
    for head in ("https://", "http://"):
        if u.startswith(head):
            u = u[len(head):]
    for head in ("www.", "m."):
        if u.startswith(head):
            u = u[len(head):]
    return u


def held_by_app(bot, person, rows, view_of):
    """-> the ids of estimated sessions a measured one already holds: the two overlap in time, and at least half of
    the estimated one's own items are links the measured one shows. Such a scroll happened in the app and came back
    in the export: it is listed once, as measured. Nothing is deleted; the export's rows and the built sessions stay
    as they are. `view_of()`: the library's view, made only when two sessions overlap in time."""
    h = person["handle"]
    apps = bot.store.app_sessions(h)
    if not apps or not rows:
        return set()
    spans = []
    for a in apps:
        t0 = _epoch(a["started_at"])
        if t0 is None:
            continue
        st = bot.store.app_session_state(h, a["id"])
        t1 = st["ended_at"] if st is not None and st["ended_at"] is not None else t0 + FOLD_OPEN
        spans.append((t0 - FOLD_GAP, max(t0, float(t1)) + FOLD_GAP, a["id"]))
    near = []
    for r in rows:
        a = _epoch(r["startedAt"]) or 0.0
        b = a + (r["events"][-1][1] if r.get("events") else 0)
        ids = [i for lo, hi, i in spans if a <= hi and b >= lo]
        if ids:
            near.append((r, ids))
    if not near:
        return set()
    view, links, out = view_of(), {}, set()
    for r, ids in near:
        own = {e[0] for e in r["events"] if e[0] is not None}
        mine = {_link_key(view.items[i].url) for i in own if i in view.items and getattr(view.items[i], "url", None)}
        if not mine:
            continue                                   # friends' posts alone: nothing says it is the same scroll
        for sid in ids:
            if sid not in links:
                row = bot.store.app_session(h, sid)
                try:
                    rec = json.loads(row["record"]) if row else {}
                except ValueError:
                    rec = {}
                links[sid] = {_link_key(i.get("url")) for i in rec.get("items") or [] if isinstance(i, dict)}
            if len(mine & links[sid]) >= max(1, -(-len(mine) * FOLD_SHARE // 1)):
                out.add(r["id"])
                break
    return out


# ---------------------------------------------------------------- what the app reads
def page(bot, person, cursor=None, limit=None, kept=None):
    """A page of the person's sessions, newest first: those the app measured and those estimated from the export,
    each marked with which it is. -> {"sessions": [...], "next": id or None}."""
    from . import lengths as L
    from .brain import names as N
    try:
        limit = max(1, min(PAGE_MOST, int(limit or PAGE)))
    except (TypeError, ValueError):
        limit = PAGE
    h = person["handle"]
    rows, meta = load(person["library"], off_of(bot.store, h)) if person.get("library") else ([], None)
    states = chats = None
    if live():
        end_due(bot.store, h)
        states, chats = bot.store.app_session_states(h), chats_of(bot.store, kept, h, rows)
    try:   # mvp88 (H-B7): a scroll the app measured is not listed again once its export comes in
        held = held_by_app(bot, person, rows, lambda: N.Lib(bot, person).view)
    except Exception as e:  # noqa: BLE001 - the type only; the list is then served whole, as before
        print(f"sessions fold: {type(e).__name__}", file=__import__("sys").stderr)
        held = set()
    keys = [(_epoch(r["startedAt"]) or 0.0, r["id"], "imp") for r in rows if r["id"] not in held]
    keys += [(_epoch(r["started_at"]) or 0.0, r["id"], "app") for r in bot.store.app_sessions(h)]
    keys.sort(key=lambda k: (-k[0], k[1]))
    start = 0
    if cursor:
        at = next((i for i, k in enumerate(keys) if k[1] == cursor), None)
        if at is None:
            raise Refused("That page of sessions is gone.", 410)
        start = at + 1
    chosen = keys[start:start + limit]
    out = []
    if any(k[2] == "imp" for k in chosen):
        lib = N.Lib(bot, person)
        by_id = {r["id"]: r for r in rows}
        # rows are newest first: the session after rows[k] in time is rows[k - 1]
        after = {r["id"]: (_epoch(rows[k - 1]["startedAt"]) - _epoch(r["startedAt"]) if k else None)
                 for k, r in enumerate(rows)}
        lengths, rate = L.load(), meta["act_rate"]
        from . import appsettings as AS
        list_private = AS.get(bot.store, h, "listPrivate")
    for _t, ident, kind in chosen:
        if kind == "imp":
            rec = record(by_id[ident], lib.view, lib.is_visible, lengths, rate, after[ident], list_private)
            out.append(dict(rec, chats=chats[ident]) if chats and chats.get(ident) else rec)
        else:
            row = bot.store.app_session(h, ident)
            try:
                rec = json.loads(row["record"]) if row else None
            except ValueError:
                rec = None
            if rec and states is not None:
                out.append(_measured(rec, states.get(ident), chats.get(ident)))
            elif rec:
                out.append(dict(rec, source="app"))
    more = start + limit < len(keys)
    return {"sessions": out, "next": chosen[-1][1] if more and chosen else None}


def main(argv=None):
    """python3 -m mvp.sessions <library> [--tz Zone]: builds the sessions and prints counts only."""
    import argparse
    ap = argparse.ArgumentParser(description="Estimate sessions from a library's export times. Prints counts only.")
    ap.add_argument("library")
    ap.add_argument("--tz", default="UTC")
    a = ap.parse_args(argv)
    meta = build(os.path.abspath(a.library), a.tz)
    from . import lengths as L
    from .libview import LibraryView
    view = LibraryView(a.library)
    rows, _ = load(a.library)
    lengths = L.load()
    mins = [estimate(r, lambda i: L.length_of(view.items[i], lengths)[0] if i in view.items else None,
                     meta["act_rate"],
                     (_epoch(rows[k - 1]["startedAt"]) - _epoch(r["startedAt"])) if k else None)["minutes"]
            for k, r in enumerate(rows)]
    mins.sort()
    print(json.dumps({"sessions": meta["sessions"], "events": meta["events"], "act_rate": meta["act_rate"],
                      "minutes_total": round(sum(mins), 1), "minutes_median": mins[len(mins) // 2] if mins else None,
                      "minutes_longest": mins[-1] if mins else None}, indent=1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
