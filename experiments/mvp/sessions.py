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
import os
import threading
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


def load(lib):
    """-> (rows newest first, meta) of the library's build, or ([], None) when there is none."""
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


def record(row, view, visible, lengths, rate, until=None):
    """One stored session as the app's ScrollSessionRecord: titles and lengths resolved now, private items and
    friends' posts counted in the time but never listed."""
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
        if not visible(item):
            private += 1
            continue
        url = str(it.url or "")
        if not url.lower().startswith(("https://", "http://")) or len(items) >= ITEMS_MOST:
            continue
        one = {"id": f"{row['id']}-{k}", "url": url[:2000], "title": (it.first_line or "Untitled")[:160]}
        if it.creator:
            one["source"] = str(it.creator)[:80]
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


def clean(ident, body):
    """A ScrollSessionRecord the app sent, kept only in the shape the app defines; anything else is refused."""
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
        out["items"].append(one)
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


# ---------------------------------------------------------------- what the app reads
def page(bot, person, cursor=None, limit=None):
    """A page of the person's sessions, newest first: those the app measured and those estimated from the export,
    each marked with which it is. -> {"sessions": [...], "next": id or None}."""
    from . import lengths as L
    from .brain import names as N
    try:
        limit = max(1, min(PAGE_MOST, int(limit or PAGE)))
    except (TypeError, ValueError):
        limit = PAGE
    h = person["handle"]
    rows, meta = load(person["library"]) if person.get("library") else ([], None)
    keys = [(_epoch(r["startedAt"]) or 0.0, r["id"], "imp") for r in rows]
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
    for _t, ident, kind in chosen:
        if kind == "imp":
            out.append(record(by_id[ident], lib.view, lib.is_visible, lengths, rate, after[ident]))
        else:
            row = bot.store.app_session(h, ident)
            try:
                rec = json.loads(row["record"]) if row else None
            except ValueError:
                rec = None
            if rec:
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
