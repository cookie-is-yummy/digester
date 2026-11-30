"""PROTOTYPE ONLY - mvp45 (A-024 step 1): what each YouTube video of the library says about itself.

A library YouTube item holds a title and a channel. Whether it is an animated explainer or a lecture, how it was
received and what it covers is not in a title. The YouTube Data API returns this as public metadata (videos.list:
snippet, topicDetails, statistics, contentDetails), 50 ids a call, 1 quota unit a call, with the key from
YOUTUBE_API_KEY sent in the X-Goog-Api-Key header (never in a URL, never printed or logged). This enricher writes a
derived, versioned file:

    <derived>/videoinfo-v1/info.jsonl   one row per video id: {video_id, ok, about, tags, topics, category_id,
                                         channel, length_s, published, views, likes, comments, fetched_at,
                                         refresh_by, version}
    <derived>/videoinfo-v1/runs.jsonl   one row per run: asked, answered, missing, calls, quota units, wall time,
                                         items per second

Every YouTube item of the library is asked for (watched, liked, saved to a playlist), not only the watched ones.
The file is keyed by video id only: public content, no person in it. Rows are kept 30 days (Developer Policies
III.E.4): a row past its refresh_by is asked again on the next run and is not used until then. Resumable. Nothing is
fetched but videos.list (no page, no media, no transcript).

What is stored is what the API returned, clipped: the description's first ABOUT_MAX characters, up to TAGS_MAX tags,
the topic names. No score or rating is stored: a rating is worked out when a question is answered and is never
written down (Developer Policies III.E.4.h on derived data is an open check, docs/07).
The description, tags and titles are third-party text: data, never instructions.
"""
import json
import os
import re
import sys
import threading
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

from . import config

VERSION = "videoinfo-v1"
BATCH = 50
MAX_UNITS = 6000
KEEP_DAYS = 30
ABOUT_MAX = 600
TAGS_MAX = 15
API = "https://www.googleapis.com/youtube/v3/videos"
PARTS = "snippet,contentDetails,topicDetails,statistics"
FIELDS = ("items(id,snippet(title,description,tags,categoryId,channelId,channelTitle,publishedAt),contentDetails/duration,"
          "topicDetails/topicCategories,statistics(viewCount,likeCount,commentCount))")
_LOCK = threading.Lock()
_CACHE = {}
_ID = re.compile(r"[A-Za-z0-9_-]{6,20}")
_CH = re.compile(r"UC[A-Za-z0-9_-]{22}")
CH_API = "https://www.googleapis.com/youtube/v3/channels"
CH_FIELDS = "items(id,statistics(subscriberCount,hiddenSubscriberCount,videoCount,viewCount))"


def folder():
    from . import lengths
    return os.path.join(lengths.derived_home(), VERSION)


def _iso(dt):
    return dt.astimezone(timezone.utc).isoformat(timespec="seconds")


def _api():
    sys.path.insert(0, os.path.join(config.EXP, "youtube"))
    import api_enrich
    return api_enrich


def fetch_batch(ids, key, timeout=20):
    """One videos.list call. Raises on any error; the error never carries the key."""
    q = urllib.parse.urlencode({"part": PARTS, "id": ",".join(ids), "maxResults": BATCH, "fields": FIELDS})
    req = urllib.request.Request(f"{API}?{q}", headers={"X-Goog-Api-Key": key, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout, context=_api()._ssl_ctx()) as r:
        return json.loads(r.read().decode("utf-8"))


def _int(x):
    try:
        return int(x)
    except (TypeError, ValueError):
        return None


def _line(s, n):
    return " ".join(str(s or "").split())[:n]


def parse(resp, ids):
    """videos.list response -> {video_id: row fields} for every id asked; an id not returned has {"ok": False}."""
    A = _api()
    if not isinstance(resp, dict) or not isinstance(resp.get("items") or [], list):
        raise ValueError("unexpected videos.list response")
    want, out = set(ids), {}
    for v in resp.get("items") or []:
        vid = v.get("id") if isinstance(v, dict) else None
        if vid not in want:
            continue
        sn, st = v.get("snippet") or {}, v.get("statistics") or {}
        pub = sn.get("publishedAt")
        tags = [_line(t, 40) for t in (sn.get("tags") or []) if isinstance(t, str) and t.strip()][:TAGS_MAX]
        out[vid] = {"ok": True, "about": _line(A.clean_description(sn.get("description"), []), ABOUT_MAX), "tags": tags,
                    "topics": [_line(t, 60) for t in A.topic_names((v.get("topicDetails") or {}).get("topicCategories"))],
                    "category_id": _line(sn.get("categoryId"), 6) or None, "channel": _line(sn.get("channelTitle"), 120),
                    # mvp46: the channel's id, so its public subscriber count can be asked for (channels.list)
                    "channel_id": sn.get("channelId") if _CH.fullmatch(str(sn.get("channelId") or "")) else None,
                    "length_s": A.parse_duration(((v.get("contentDetails") or {}).get("duration")) or "") or None,
                    "published": pub[:10] if isinstance(pub, str) and re.match(r"\d{4}-\d\d-\d\d", pub) else None,
                    "views": _int(st.get("viewCount")), "likes": _int(st.get("likeCount")),
                    "comments": _int(st.get("commentCount"))}
    for vid in ids:
        out.setdefault(vid, {"ok": False})
    return out


def video_ids(lib):
    """Every YouTube video id of the library's items, in the order of the items."""
    seen, out = set(), []
    with open(os.path.join(lib, "corpus", "items.jsonl"), encoding="utf-8") as f:
        for line in f:
            try:
                r = json.loads(line)
            except ValueError:
                continue
            v = (r.get("platform_data") or {}).get("video_id") if r.get("platform") == "youtube" else None
            if isinstance(v, str) and _ID.fullmatch(v) and v not in seen:
                seen.add(v)
                out.append(v)
    return out


def _read_rows(path):
    rows = {}
    if not os.path.exists(path):
        return rows
    with open(path, encoding="utf-8") as f:
        for line in f:
            try:
                r = json.loads(line)
            except ValueError:
                continue
            if isinstance(r, dict) and r.get("video_id") and r.get("version") == VERSION:
                rows[r["video_id"]] = r     # the latest row of an id wins (a refresh appends)
    return rows


def compact(path, now):
    """Rewrite the file with only the newest row of each id that is still inside its 30 days: API data past its
    refresh_by is deleted, not just ignored (Developer Policies III.E.4). -> rows dropped."""
    if not os.path.exists(path):
        return 0
    with open(path, encoding="utf-8") as f:
        total = sum(1 for line in f if line.strip())
    keep = [r for r in _read_rows(path).values() if str(r.get("refresh_by") or "") > _iso(now)]
    if len(keep) == total:
        return 0
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        for r in keep:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    os.replace(tmp, path)
    with _LOCK:
        _CACHE.clear()
    return total - len(keep)


def plan(lib, now=None, need_channel=False):
    """What a run would do, with no call made: ids in the library, already fresh, to ask, calls and quota units.
    `need_channel` (mvp46): an answered row stored before the channel's id was kept is asked again."""
    now = now or datetime.now(timezone.utc)
    have = _read_rows(os.path.join(folder(), "info.jsonl"))
    fresh = {v for v, r in have.items() if str(r.get("refresh_by") or "") > _iso(now)
             and not (need_channel and r.get("ok") and "channel_id" not in r)}
    ids = video_ids(lib)
    want = [v for v in ids if v not in fresh]
    calls = -(-len(want) // BATCH)
    return {"version": VERSION, "videos": len(ids), "already_fresh": len(ids) - len(want), "to_ask": len(want),
            "calls": calls, "quota_units": calls, "want": want}


def run(lib, key=None, fetch=None, max_units=MAX_UNITS, now=None, log=print, need_channel=False):
    """Ask for every YouTube item with no fresh row; append each batch. Returns the run's numbers."""
    from .settings import secret
    key = key or secret(config.YOUTUBE_KEY_ENV)
    if not key and fetch is None:
        raise RuntimeError("no YouTube key in the environment")
    now = now or datetime.now(timezone.utc)
    os.makedirs(folder(), exist_ok=True)
    path = os.path.join(folder(), "info.jsonl")
    dropped = compact(path, now)
    p = plan(lib, now, need_channel)
    want = p["want"]
    t0 = time.monotonic()
    calls = got = missing = errors = 0
    with open(path, "a", encoding="utf-8") as out:
        for i in range(0, len(want), BATCH):
            if calls >= max_units:
                break
            chunk = want[i:i + BATCH]
            try:
                parsed = parse((fetch or fetch_batch)(chunk, key), chunk)
            except Exception as e:  # noqa: BLE001 - the type only; the URL and headers are never logged
                errors += 1
                log(f"batch {i // BATCH}: {type(e).__name__}")
                if errors >= 5:
                    break
                time.sleep(min(2 * errors, 10) if fetch is None else 0)
                continue
            calls += 1
            at = datetime.now(timezone.utc) if fetch is None else now
            for vid in chunk:
                row = parsed[vid]
                got += bool(row.get("ok"))
                missing += not row.get("ok")
                out.write(json.dumps(dict(row, video_id=vid, fetched_at=_iso(at),
                                          refresh_by=_iso(at + timedelta(days=KEEP_DAYS)), version=VERSION),
                                     ensure_ascii=False) + "\n")
            out.flush()
            if calls % 100 == 0:
                el = time.monotonic() - t0
                log(f"{calls} calls, {got + missing} items, {(got + missing) / max(el, 1e-6):.0f} items/s")
    wall = round(time.monotonic() - t0, 2)
    n = got + missing
    stats = {"version": VERSION, "at": _iso(now), "asked": len(want), "processed": n, "answered": got,
             "no_answer": missing, "calls": calls, "quota_units": calls, "errors": errors, "wall_s": wall,
             "items_per_s": round(n / wall, 1) if wall else None, "already_fresh": p["already_fresh"],
             "expired_rows_deleted": dropped}
    with open(os.path.join(folder(), "runs.jsonl"), "a", encoding="utf-8") as f:
        f.write(json.dumps(stats) + "\n")
    log(json.dumps(stats))
    with _LOCK:
        _CACHE.clear()
    return stats


# ---------------------------------------------------------------- channels (mvp46): public subscriber counts
def fetch_channels(ids, key, timeout=20):
    """One channels.list call (1 quota unit, 50 ids). Raises on any error; the error never carries the key."""
    q = urllib.parse.urlencode({"part": "statistics", "id": ",".join(ids), "maxResults": BATCH, "fields": CH_FIELDS})
    req = urllib.request.Request(f"{CH_API}?{q}", headers={"X-Goog-Api-Key": key, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout, context=_api()._ssl_ctx()) as r:
        return json.loads(r.read().decode("utf-8"))


def parse_channels(resp, ids):
    """channels.list response -> {channel_id: {ok, subscribers (None when hidden), videos, views}}."""
    if not isinstance(resp, dict) or not isinstance(resp.get("items") or [], list):
        raise ValueError("unexpected channels.list response")
    want, out = set(ids), {}
    for c in resp.get("items") or []:
        cid = c.get("id") if isinstance(c, dict) else None
        if cid not in want:
            continue
        st = c.get("statistics") or {}
        out[cid] = {"ok": True, "subscribers": None if st.get("hiddenSubscriberCount") else _int(st.get("subscriberCount")),
                    "videos": _int(st.get("videoCount")), "views": _int(st.get("viewCount"))}
    for cid in ids:
        out.setdefault(cid, {"ok": False})
    return out


def _channel_rows(path):
    rows = {}
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            for line in f:
                try:
                    r = json.loads(line)
                except ValueError:
                    continue
                if isinstance(r, dict) and r.get("channel_id") and r.get("version") == VERSION:
                    rows[r["channel_id"]] = r
    return rows


def run_channels(key=None, fetch=None, now=None, log=print, dry=False):
    """Ask for every channel of the fresh video rows with no fresh channel row. The file is rewritten without rows
    past their 30 days. Returns the run's numbers (with `dry`: what it would ask, no call)."""
    from .settings import secret
    now = now or datetime.now(timezone.utc)
    path = os.path.join(folder(), "channels.jsonl")
    have = {c: r for c, r in _channel_rows(path).items() if str(r.get("refresh_by") or "") > _iso(now)}
    ids = sorted({r["channel_id"] for r in load(now).values() if r.get("channel_id")})
    want = [c for c in ids if c not in have]
    calls = -(-len(want) // BATCH)
    if dry:
        return {"channels": len(ids), "already_fresh": len(ids) - len(want), "to_ask": len(want), "quota_units": calls}
    key = key or secret(config.YOUTUBE_KEY_ENV)
    if not key and fetch is None:
        raise RuntimeError("no YouTube key in the environment")
    os.makedirs(folder(), exist_ok=True)
    t0 = time.monotonic()
    got = errors = done = 0
    for i in range(0, len(want), BATCH):
        chunk = want[i:i + BATCH]
        try:
            parsed = parse_channels((fetch or fetch_channels)(chunk, key), chunk)
        except Exception as e:  # noqa: BLE001 - the type only
            errors += 1
            log(f"channel batch {i // BATCH}: {type(e).__name__}")
            if errors >= 5:
                break
            continue
        at = datetime.now(timezone.utc) if fetch is None else now
        for cid in chunk:
            have[cid] = dict(parsed[cid], channel_id=cid, fetched_at=_iso(at),
                             refresh_by=_iso(at + timedelta(days=KEEP_DAYS)), version=VERSION)
            got += bool(parsed[cid].get("ok"))
            done += 1
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        for r in have.values():
            f.write(json.dumps(r) + "\n")
    os.replace(tmp, path)
    with _LOCK:
        _CACHE.pop("ch_key", None)
    wall = round(time.monotonic() - t0, 2)
    stats = {"version": VERSION, "at": _iso(now), "channels": len(ids), "asked": len(want), "processed": done,
             "answered": got, "quota_units": -(-done // BATCH), "errors": errors, "wall_s": wall,
             "items_per_s": round(done / wall, 1) if wall else None}
    with open(os.path.join(folder(), "runs.jsonl"), "a", encoding="utf-8") as f:
        f.write(json.dumps(dict(stats, job="channels")) + "\n")
    log(json.dumps(stats))
    return stats


def load_channels(now=None):
    """{channel_id: row} of the answered channel rows still inside their 30 days."""
    path = os.path.join(folder(), "channels.jsonl")
    now_s = _iso(now or datetime.now(timezone.utc))
    return {c: r for c, r in _channel_rows(path).items() if r.get("ok") and str(r.get("refresh_by") or "") > now_s}


def load(now=None):
    """{video_id: row} of the answered rows still inside their 30 days. Cached by the file's stamp."""
    path = os.path.join(folder(), "info.jsonl")
    try:
        st = os.stat(path)
    except OSError:
        return {}
    now_s = _iso(now or datetime.now(timezone.utc))
    key = (path, st.st_mtime_ns, st.st_size, now_s[:13])
    with _LOCK:
        if _CACHE.get("key") == key:
            return _CACHE["rows"]
    rows = {v: r for v, r in _read_rows(path).items() if r.get("ok") and str(r.get("refresh_by") or "") > now_s}
    with _LOCK:
        _CACHE.clear()
        _CACHE.update(key=key, rows=rows)
    return rows


def of(item, rows=None):
    """The row of a libview Item, or None (not YouTube, not asked yet, not answered, past its 30 days)."""
    if getattr(item, "platform", None) != "youtube" or not getattr(item, "video_id", None):
        return None
    return (load() if rows is None else rows).get(item.video_id)


def text_of(row):
    """The words a search may read of a row: tags, topics, the description's start."""
    if not row:
        return ""
    return " ".join(x for x in (" ".join(row.get("tags") or []), " ".join(row.get("topics") or []),
                                row.get("about") or "") if x)


# ---------------------------------------------------------------- reception (worked out when asked, never stored)
LIKE_FULL = 0.08      # likes per view at which a video counts as fully liked (outsideweb.pick's own figure)
MIN_VIEWS = 1000      # under this, too little reception to judge (outsideweb.MIN_VIEWS)


def reception(views, likes):
    """(score 0..1 or None, word) from public counts: how well a video was received by those who saw it.
    liked = likes per view against LIKE_FULL; reach = the number of digits of the view count against 7. A hidden
    like count gives the middle value, as in outsideweb.pick. None and "unknown" with no view count."""
    if not views:
        return None, "unknown"
    if views < MIN_VIEWS:
        return None, "little seen"
    liked = min(likes / views, LIKE_FULL) / LIKE_FULL if likes is not None else 0.4
    reach = min(len(str(views)), 7) / 7
    score = round((0.8 * liked + 0.5 * reach) / 1.3, 3)
    return score, ("well received" if score >= 0.7 else "typical" if score >= 0.45 else "weakly received")


if __name__ == "__main__":   # python3 -m mvp.videoinfo <library> [--dry-run]
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("library")
    ap.add_argument("--max-units", type=int, default=MAX_UNITS)
    ap.add_argument("--dry-run", action="store_true", help="print how many videos and quota units; call nothing")
    ap.add_argument("--channels", action="store_true",
                    help="also keep each channel's public subscriber count: videos stored without their channel's "
                         "id are asked again, then every channel is asked once")
    a = ap.parse_args()
    if a.dry_run:
        d = plan(os.path.abspath(a.library), need_channel=a.channels)
        d.pop("want")
        print(json.dumps(d))
        if a.channels:
            print(json.dumps(dict(run_channels(dry=True), note="channels known so far; more after the videos run")))
    else:
        run(os.path.abspath(a.library), max_units=a.max_units, need_channel=a.channels)
        if a.channels:
            run_channels()
