"""PROTOTYPE ONLY - the chat core's outside search (mvp40; docs/amendments.md A-023, Proposed).

`engine(bot, person, now)` -> a function `(site, query, limit) -> {"status": "ok", "rows": [...]}` or
`{"status": <why>, "line": <code's words for the model>}`; None when the person has not allowed it.

- Official APIs only. YouTube: the Data API with the project's key (search.list, then videos.list checks each
  row exactly as outside.py does: public, embeddable, not live, not made for kids, a known length). Instagram: the
  Graph API's Hashtag Search, only when a token and an Instagram user id are set (Meta's App Review for "Instagram
  Public Content Access" is needed before the token works; see DESIGN 37.4). Nothing is scraped; no page is fetched.
- What leaves this computer: the query the tool cleaned (tools.run_outside_search), and nothing else.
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


def youtube(store, handle, q, limit, http=None, now=None):
    """Checked YouTube rows for one query, through outside.py's cache and counts."""
    http = http or O.http_get
    now = now or datetime.now(timezone.utc)
    key = O._secret(config.YOUTUBE_KEY_ENV)
    if not config.OUTSIDE_ON or not key:
        return _stop("off", "outside search is not set up on this computer (no YouTube key)")
    day = datetime.now(timezone.utc).astimezone(O.ZoneInfo(config.OUTSIDE_DAY_TZ)).date().isoformat()
    since = O._iso(now - timedelta(hours=config.OUTSIDE_CACHE_HOURS))
    store.x("DELETE FROM outside_cache WHERE at<?", (since,))
    ck = hashlib.sha256(json.dumps(["brain", q.lower(), config.OUTSIDE_REGION]).encode()).hexdigest()
    row = store.one("SELECT results FROM outside_cache WHERE key=? AND at>=?", (ck, since))
    if row is not None:
        checked = json.loads(row["results"])
    else:
        used_all = max(store.one("SELECT COUNT(*) n FROM outside_searches WHERE day=?", (day,))["n"],
                       O._shared_count(day))
        used_me = store.one("SELECT COUNT(*) n FROM outside_searches WHERE day=? AND handle=?", (day, handle))["n"]
        if used_all >= config.OUTSIDE_PER_DAY or used_me >= config.OUTSIDE_PER_PERSON:
            return _stop("limit", "the day's outside searches are used up; none can be made until tomorrow")
        sid = store.x("INSERT INTO outside_searches(handle,day,at,status) VALUES(?,?,?,?)",
                      (handle, day, O._iso(now), "sent")).lastrowid
        O._shared_add(day, O._iso(now))
        try:
            resp = http(O.SEARCH_API, {"part": "snippet", "type": "video", "videoEmbeddable": "true",
                                       "safeSearch": "strict", "maxResults": config.OUTSIDE_FETCH,
                                       "regionCode": config.OUTSIDE_REGION, "q": q}, key)
            ids = []
            for it in (resp or {}).get("items") or []:
                vid = ((it or {}).get("id") or {}).get("videoId") if isinstance(it, dict) else None
                if isinstance(vid, str) and re.fullmatch(r"[A-Za-z0-9_-]{6,20}", vid) and vid not in ids:
                    ids.append(vid)
            checked = []
            if ids:
                checked = O.check_videos(http(O.VIDEOS_API, {"part": "snippet,status,contentDetails",
                                                             "id": ",".join(ids), "maxResults": len(ids)}, key),
                                         ids, region=config.OUTSIDE_REGION)
        except Exception as e:  # noqa: BLE001 - an HTTP error, a timeout, quota used up: the type only is kept
            store.x("UPDATE outside_searches SET status=? WHERE id=?", (f"error:{type(e).__name__}", sid))
            return _stop("error", "the outside search failed; nothing came back")
        store.x("UPDATE outside_searches SET status='ok' WHERE id=?", (sid,))
        store.x("INSERT OR REPLACE INTO outside_cache(key,results,at) VALUES(?,?,?)", (ck, json.dumps(checked),
                                                                                    O._iso(now)))
    rows = [{"title": v["title"], "channel": v["channel"], "video_id": v["video_id"],
             "minutes": round((v.get("duration_s") or 0) / 60, 1) or None} for v in checked[:limit]]
    return {"status": "ok", "rows": rows} if rows else _stop("none", "the outside search found nothing")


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

    def run(site, q, limit):
        if site == "instagram":
            return instagram(bot.store, q, limit, http=ig_http)
        return youtube(bot.store, h, q, limit, http=http)
    return run
