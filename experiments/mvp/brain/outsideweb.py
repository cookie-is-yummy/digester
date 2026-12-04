"""PROTOTYPE ONLY - the chat core's outside search (mvp40; docs/amendments.md A-023, Proposed).

`engine(bot, person, now)` -> a function `(site, query, limit) -> {"status": "ok", "rows": [...]}` or
`{"status": <why>, "line": <code's words for the model>}`; None when the person has not allowed it.

- Official APIs only. YouTube: the Data API with the project's key (search.list, then videos.list checks each
  row exactly as outside.py does: public, embeddable, not live, not made for kids, a known length). Instagram: the
  Graph API's Hashtag Search, only when a token and an Instagram user id are set (Meta's App Review for "Instagram
  Public Content Access" is needed before the token works; see DESIGN 37.4). Nothing is scraped; no page is fetched.
- What leaves this computer: the query the tool cleaned (tools.run_outside_search), and nothing else.
- Quality (mvp41): code asks for 25 candidates, reads each one's length, views, likes, date and description, drops
  the weak ones (`pick`), ranks the rest, keeps one per channel, and never hands a video that went out in an answer again within 30 days.
- Limits: outside.py's own tables and counts (one cached result per query for 24 hours, the day's caps for everyone
  and per person, shared with today's bot); Instagram's 30 hashtags a week is counted here.
- A person's switch: they say "allow web search" (code's reply names what leaves); "stop web search" ends it.
"""
import hashlib
import json
import os
import re
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

from .. import config
from .. import outside as O

ALLOW_STATE = "brainweb:{h}"
IG_TOKEN_ENV, IG_USER_ENV = "INSTAGRAM_GRAPH_TOKEN", "INSTAGRAM_USER_ID"
IG_API = "https://graph.facebook.com"
IG_PER_WEEK = 25   # Meta allows 30 unique hashtags per account in a rolling 7 days; the rest is headroom
IG_STATE = "brainweb_ig_tags"
ALLOW = re.compile(r"^(?:allow|turn on|enable)\s+(?:the\s+)?web\s+search(?:es)?$")
STOP = re.compile(r"^(?:stop|turn off|disable)\s+(?:the\s+)?web\s+search(?:es)?$")
ALLOWED_LINE = ("Okay. When a question calls for new ideas, I can now search YouTube for them. Only the few topic "
                "words of that search leave this computer, to YouTube (Google). The words can reflect what you "
                "like, but never a channel's name, a handle or a title from your history. Say \"stop web search\" "
                "to end it.")
STOPPED_LINE = "Done. I will not search outside your own items."


def allowed(store, h):
    return bool((store.get_state(ALLOW_STATE.format(h=h)) or {}).get("on"))


def command(bot, person, text, now):
    """The reply to "allow web search" / "stop web search" (code's words), or None."""
    t = " ".join(str(text or "").lower().strip().rstrip("?.!").split())
    key = ALLOW_STATE.format(h=person["handle"])
    if ALLOW.match(t):
        bot.store.set_state(key, {"on": True, "at": now.isoformat() if isinstance(now, datetime) else str(now)})
        return ALLOWED_LINE
    if STOP.match(t):
        bot.store.set_state(key, {"on": False})
        return STOPPED_LINE
    return None


def ig_get(url, params, token, timeout=10):
    """One GET to the Graph API. The token goes in a header; errors never carry it."""
    req = urllib.request.Request(f"{url}?{urllib.parse.urlencode(params)}",
                                 headers={"Authorization": f"Bearer {token}", "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout, context=O._ssl_ctx()) as r:
        return json.loads(r.read().decode("utf-8"))


def instagram_ready():
    return bool(O._secret(IG_TOKEN_ENV) and os.environ.get(IG_USER_ENV))


def _stop(status, line):
    return {"status": status, "line": line}


# mvp41: better finds. One search costs the same quota for 8 rows or 25, so code asks for 25 and picks: it reads each
# video's length, views, likes, date and description (videos.list), drops what is unlikely to be worth a
# recommendation, ranks the rest, and keeps one per channel. The thresholds are a first guess, not measured.
FETCH = 50               # mvp57: YouTube's own most for one search (was 25); the cost of a search is the same
PER_CHANNEL_WIDE = 2      # videos of one channel in a search that asked for more than 5 rows (1 otherwise)
MIN_VIEWS = 1000         # under this, too little reception to judge
SHORT_S = 61             # a Short; kept only when a short video was asked for
SHOWN_STATE, SHOWN_DAYS, SHOWN_MAX = "brainweb_shown:{h}", 30, 200
LENGTHS = ("any", "short", "medium", "long")   # YouTube's own: under 4 minutes, 4 to 20, over 20
_WORD = re.compile(r"[a-z]{3,}")
_STOP = {"the", "and", "for", "with", "how", "what", "your", "you", "from", "that", "this", "best", "video", "videos"}


def _stems(text):
    return {w[:5] for w in _WORD.findall(str(text or "").lower()) if w not in _STOP}


def _int(x):
    try:
        return int(x)
    except (TypeError, ValueError):
        return None


def details(resp):
    """videos.list response -> {video_id: {views, likes, published, about}} (what is there; a hidden count is None)."""
    out = {}
    for v in (resp or {}).get("items") or []:
        if not isinstance(v, dict) or not isinstance(v.get("id"), str):
            continue
        sn, st = v.get("snippet") or {}, v.get("statistics") or {}
        out[v["id"]] = {"views": _int(st.get("viewCount")), "likes": _int(st.get("likeCount")),
                        "published": str(sn.get("publishedAt") or "")[:7] or None,
                        "about": " ".join(str(sn.get("description") or "").split())[:200]}
    return out


def pick(checked, q, length="any", avoid=(), per_channel=1):
    """The checked videos worth showing, best first, `per_channel` of a channel at most (one, unless told). Dropped: a Short (unless a short video was
    asked for), a video with too few views, a title in capitals, a title that holds an avoided word, and a video
    whose title and description hold no word of the query."""
    want = _stems(q)
    bad = [a for a in (" ".join(str(x).lower().split()) for x in avoid or ()) if a]
    scored = []
    for n, v in enumerate(checked):
        title = str(v.get("title") or "")
        low = title.lower()
        if (v.get("duration_s") or 0) < SHORT_S and length != "short":
            continue
        if "#shorts" in low and length != "short":
            continue
        if v.get("views") is not None and v["views"] < MIN_VIEWS:
            continue
        letters = [c for c in title if c.isalpha()]
        if len(letters) >= 12 and sum(c.isupper() for c in letters) / len(letters) > 0.6:
            continue
        if any(a in low for a in bad):
            continue
        # mvp45: a query may name a channel, so the channel's own name counts as the title does
        in_title = len(want & (_stems(title) | _stems(v.get("channel"))))
        in_about = len(want & _stems(v.get("about")))
        if want and not in_title and not in_about:
            continue
        fit = (in_title + 0.5 * min(in_about, len(want) - in_title)) / max(len(want), 1)
        views, likes = v.get("views"), v.get("likes")
        liked = min(likes / views, 0.08) / 0.08 if views and likes is not None else 0.4
        reach = min(len(str(views)), 7) / 7 if views else 0.4
        scored.append((-(2.0 * fit + 0.8 * liked + 0.5 * reach), n, v))
    out, seen = [], {}
    for _, _, v in sorted(scored, key=lambda x: x[:2]):
        ch = str(v.get("channel") or "").lower()
        if seen.get(ch, 0) >= max(1, per_channel):
            continue
        seen[ch] = seen.get(ch, 0) + 1
        out.append(v)
    return out


def shown(store, h, now):
    """The outside videos this person was already handed in the last SHOWN_DAYS days."""
    since = (now - timedelta(days=SHOWN_DAYS)).isoformat()
    got = store.get_state(SHOWN_STATE.format(h=h)) or {}
    return {k: at for k, at in got.items() if isinstance(at, str) and at >= since}


def mark_shown(store, h, ids, now):
    got = shown(store, h, now)
    for i in ids:
        got[i] = now.isoformat()
    keep = dict(sorted(got.items(), key=lambda kv: kv[1])[-SHOWN_MAX:])
    store.set_state(SHOWN_STATE.format(h=h), keep)


def youtube(store, handle, q, limit, http=None, now=None, opts=None):
    """Checked, picked YouTube rows for one query, through outside.py's cache and counts. `opts`: length (YouTube's
    own duration filter), years (only videos newer than this many years), avoid (words a title must not hold; they
    never leave this computer)."""
    http = http or O.http_get
    now = now or datetime.now(timezone.utc)
    opts = opts or {}
    length = opts.get("length") if opts.get("length") in LENGTHS else "any"
    years = opts.get("years") if isinstance(opts.get("years"), int) and 1 <= opts["years"] <= 10 else None
    key = O._secret(config.YOUTUBE_KEY_ENV)
    if not config.OUTSIDE_ON or not key:
        return _stop("off", "outside search is not set up on this computer (no YouTube key)")
    day = datetime.now(timezone.utc).astimezone(O.ZoneInfo(config.OUTSIDE_DAY_TZ)).date().isoformat()
    since = O._iso(now - timedelta(hours=config.OUTSIDE_CACHE_HOURS))
    store.x("DELETE FROM outside_cache WHERE at<?", (since,))
    ck = hashlib.sha256(json.dumps(["brain3", q.lower(), config.OUTSIDE_REGION, length, years]).encode()).hexdigest()
    row = store.one("SELECT results FROM outside_cache WHERE key=? AND at>=?", (ck, since))
    if row is not None:
        checked = json.loads(row["results"])
    else:
        used_all = max(store.one("SELECT COUNT(*) n FROM outside_searches WHERE day=?", (day,))["n"],
                       O._shared_count(day))
        used_me = store.one("SELECT COUNT(*) n FROM outside_searches WHERE day=? AND handle=?", (day, handle))["n"]
        if used_all >= config.OUTSIDE_PER_DAY or used_me >= config.outside_per_person():
            return _stop("limit", "the day's outside searches are used up; none can be made until tomorrow")
        sid = store.x("INSERT INTO outside_searches(handle,day,at,status) VALUES(?,?,?,?)",
                      (handle, day, O._iso(now), "sent")).lastrowid
        O._shared_add(day, O._iso(now))
        params = {"part": "snippet", "type": "video", "videoEmbeddable": "true", "safeSearch": "strict",
                  "maxResults": FETCH, "regionCode": config.OUTSIDE_REGION, "q": q}
        if length != "any":
            params["videoDuration"] = length
        if years:
            params["publishedAfter"] = (now - timedelta(days=365 * years)).strftime("%Y-%m-%dT00:00:00Z")
        try:
            resp = http(O.SEARCH_API, params, key)
            ids = []
            for it in (resp or {}).get("items") or []:
                vid = ((it or {}).get("id") or {}).get("videoId") if isinstance(it, dict) else None
                if isinstance(vid, str) and re.fullmatch(r"[A-Za-z0-9_-]{6,20}", vid) and vid not in ids:
                    ids.append(vid)
            checked = []
            if ids:
                got = http(O.VIDEOS_API, {"part": "snippet,status,contentDetails,statistics", "id": ",".join(ids),
                                          "maxResults": len(ids)}, key)
                more = details(got)
                checked = [dict(v, **more.get(v["video_id"], {}))
                           for v in O.check_videos(got, ids, region=config.OUTSIDE_REGION)]
        except Exception as e:  # noqa: BLE001 - an HTTP error, a timeout, quota used up: the type only is kept
            store.x("UPDATE outside_searches SET status=? WHERE id=?", (f"error:{type(e).__name__}", sid))
            return _stop("error", "the outside search failed; nothing came back")
        store.x("UPDATE outside_searches SET status='ok' WHERE id=?", (sid,))
        store.x("INSERT OR REPLACE INTO outside_cache(key,results,at) VALUES(?,?,?)", (ck, json.dumps(checked),
                                                                                    O._iso(now)))
    if not checked:
        return _stop("none", "the outside search found nothing")
    best = pick(checked, q, length, opts.get("avoid") or (), per_channel=PER_CHANNEL_WIDE if limit > 5 else 1)
    seen = shown(store, handle, now)
    fresh = [v for v in best if v["video_id"] not in seen]
    rows = [{"title": v["title"], "channel": v["channel"], "video_id": v["video_id"],
             "minutes": round((v.get("duration_s") or 0) / 60, 1) or None, "views": v.get("views"),
             "likes": v.get("likes"), "published": v.get("published"), "about": v.get("about") or None}
            for v in fresh[:limit]]
    if not rows:
        return _stop("none", "the outside search found videos, but none good enough to suggest" if not best else
                     "the outside search found only videos they were already shown")
    return {"status": "ok", "rows": rows}


def instagram(store, q, limit, http=None, now=None):
    """Top public posts of one hashtag (the query's words joined), through the Graph API's Hashtag Search."""
    http = http or ig_get
    now = now or datetime.now(timezone.utc)
    token, user = O._secret(IG_TOKEN_ENV), os.environ.get(IG_USER_ENV)
    if not token or not user:
        return _stop("off", "Instagram search is not connected on this computer; use site youtube")
    tag = re.sub(r"[^a-z0-9]", "", q.lower())[:60]
    if len(tag) < 2:
        return _stop("no_words", "the query has no letters a hashtag can hold")
    week = (now - timedelta(days=7)).isoformat()
    seen = {t: at for t, at in (store.get_state(IG_STATE) or {}).items() if isinstance(at, str) and at >= week}
    key = hashlib.sha256(tag.encode()).hexdigest()[:16]   # the week's count keeps no word of any query
    if key not in seen and len(seen) >= IG_PER_WEEK:
        return _stop("limit", "this week's Instagram hashtag searches are used up; use site youtube")
    seen[key] = now.isoformat()
    store.set_state(IG_STATE, seen)
    try:
        found = http(f"{IG_API}/ig_hashtag_search", {"user_id": user, "q": tag}, token)
        hid = ((found or {}).get("data") or [{}])[0].get("id")
        if not isinstance(hid, str) or not re.fullmatch(r"\d{1,30}", hid):
            return _stop("none", "Instagram has no such hashtag")
        media = http(f"{IG_API}/{hid}/top_media", {"user_id": user, "fields": "id,caption,media_type,permalink",
                                                   "limit": 10}, token)
    except Exception:  # noqa: BLE001 - the type only would be kept; nothing of the request is logged
        return _stop("error", "the Instagram search failed; nothing came back")
    rows = []
    for m in (media or {}).get("data") or []:
        link = m.get("permalink") if isinstance(m, dict) else None
        if not isinstance(link, str) or not re.match(r"^https://www\.instagram\.com/(?:p|reel)/[\w-]+/?$", link):
            continue
        cap = " ".join(str(m.get("caption") or "").split())
        rows.append({"title": (cap[:80] or f"A post tagged #{tag}"), "channel": f"#{tag}", "permalink": link})
    rows = rows[:limit]
    return {"status": "ok", "rows": rows} if rows else _stop("none", "the Instagram search found nothing")


def engine(bot, person, now=None, http=None, ig_http=None):
    """The backend of `outside_search` for this person, or None when they have not allowed it."""
    h = person["handle"]
    if not allowed(bot.store, h):
        return None

    def run(site, q, limit, opts=None):
        if site == "instagram":
            return instagram(bot.store, q, limit, http=ig_http)
        return youtube(bot.store, h, q, limit, http=http, opts=opts)
    return run
