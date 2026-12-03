"""mvp80 (plan B5; app-branch A-012, A-046 here): the tracker's three read-only ops over a person's own history.

`history_stats`, `history_day` and `history_trends`: JSON in, JSON out, counting only. No model is asked and nothing
is written. The sums follow the app's own reference (`app/src/tracker/stats.ts`), so the page reads the same numbers
from either store. What differs is said in A-046:

- the minutes are those of the estimated sessions (sessions-v1: real video lengths where they are known), never a
  flat figure a kind, so the Tracker and the History page add up;
- days, weekdays and hours are the person's own (their time zone);
- every bar and part carries its `label`: the app's HTTP store has no names of its own;
- a friend's post and a private item are counted, never named: no title, no channel, no topic. Which items are
  private is read at each request, never kept with the table.

The table of events is DERIVED and held in memory only: it is built again whenever the sessions, the themes or the
time zone change, and dropped when a person deletes their data.
"""
import os
import threading
from collections import namedtuple
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from . import sessions as SES

VERSION = "tracker-v1"
ACTION = {"watch": "watched", "view": "watched", "like": "liked", "save": "saved", "collection": "saved",
          "share_self": "shared", "share_friend": "shared"}
ACTIONS = ("watched", "saved", "shared", "liked")
MEDIA = ("video", "reel", "post", "article")
# the kind of place a platform is. Open for the founders (A-046): the app's docs say YouTube is "streaming", its
# mock says "social".
SOURCE_KIND = {"youtube": "streaming", "instagram": "social"}
SOURCE_KIND_NAMES = {"social": "Social media", "streaming": "Streaming services", "browsing": "Browsing",
                     "news": "News and traditional media", "other": "Other"}
PLATFORM_NAMES = {"instagram": "Instagram", "youtube": "YouTube"}
WEEKDAYS = ("Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday")
WEEK_ORDER = (1, 2, 3, 4, 5, 6, 0)                 # Monday first, as the bars show them
PERIODS = {"last_month": 30, "last_3_months": 91, "last_12_months": 365, "all": None}
DIMS = ("platform", "source_kind", "theme_id", "media_kind", "creator", "weekday", "hour")
BARS_MOST, DAY_ITEMS, TEXT = 100, 200, 200
TOPICS_PENDING = "Topics are still being worked out from what you watched."
RECORDS_PENDING = "Records come once your sessions are estimated."

E = namedtuple("E", "t day wd hour platform skind media action topic channel item friend private minutes")
Refused = SES.Refused

_LOCK = threading.Lock()
_TABLES = {}


# ---------------------------------------------------------------- the table of events
def _stamp(path):
    try:
        return os.stat(path).st_mtime_ns
    except OSError:
        return None


def forget():
    with _LOCK:
        _TABLES.clear()


def private(tab, is_visible):
    """The table's events as this request may read them: an item hidden now has no topic and no channel, and is
    marked private. Read at every request: what is hidden can change with no rebuild of anything else."""
    hidden = {i for i in tab["items"] if not is_visible(i)}
    if not hidden:
        return tab
    return dict(tab, events=[e._replace(topic=None, channel=None, private=True) if e.item in hidden else e
                             for e in tab["events"]])


def table(bot, person):
    """-> {"events": [E] oldest first, "themes": the build or None, "sessions": whether they are built, "items":
    the ids of the items in it}. No event is marked private here (see `private`)."""
    from . import lengths as L
    from . import themes as T
    from .brain import names as N
    lib, tz = os.path.abspath(person["library"]), person.get("timezone") or "UTC"
    th = T.load(lib)
    key = (tz, _stamp(os.path.join(SES.folder(lib), "meta.json")),
           _stamp(os.path.join(lib, "corpus", "interactions.jsonl")), id(th),
           id(bot.view(lib)))     # mvp90: a source's history switched off or on makes a new view
    with _LOCK:
        got = _TABLES.get(lib)
        if got and got[0] == key:
            return got[1]
    zone = ZoneInfo(tz)
    items = bot.view(lib).items
    rows, meta = SES.load(lib, SES.off_of(bot.store, person["handle"]) if person.get("handle") else None)
    out = []

    def add(t, item, kind, platform, media, minutes):
        at = datetime.fromtimestamp(t, zone)
        it = items.get(item) if item is not None else None
        if item is not None and it is None:
            return                                     # an item the library no longer has: not a friend's post
        friend = item is None
        named = not friend
        media = media if media in MEDIA else ("video" if platform == "youtube" else "post")
        tid = th.theme_id(item) if th is not None and named else None
        topic = str(tid) if tid is not None and th.shown(tid) else None
        out.append(E(t, at.date().toordinal(), (at.weekday() + 1) % 7, at.hour, platform or "other",
                     SOURCE_KIND.get(platform, "other"), media, ACTION[kind],
                     topic, (str(it.creator)[:TEXT] if named and it.creator else None),
                     item if not friend else None, friend, False, minutes))

    if rows and meta:
        lengths, rate = L.load(), meta["act_rate"]

        def length_of(item_id):
            it = items.get(item_id)
            return L.length_of(it, lengths)[0] if it is not None else None

        old = list(reversed(rows))                     # stored newest first
        for k, row in enumerate(old):
            start = SES._epoch(row["startedAt"]) or 0.0
            until = (SES._epoch(old[k + 1]["startedAt"]) - start) if k + 1 < len(old) else None
            per = SES.estimate(row, length_of, rate, until)["per"]
            for (item, off, kind, platform, media), (secs, _len, _prog) in zip(row["events"], per):
                if kind in ACTION:
                    add(start + off, item, kind, platform, media, secs / 60.0)
    else:                                              # no sessions yet: the acts themselves, a flat figure a kind
        km = SES.PARAMS["kind_minutes"]
        for t, item, kind, platform, media in SES.events(bot.view(lib)):
            if kind in ACTION:
                add(t, item, kind, platform, media,
                    km.get(media if media in km else ("video" if platform == "youtube" else "post"), km["post"])
                    if kind in SES.SEEN else 0.0)
    out.sort(key=lambda e: e.t)
    got = {"events": out, "themes": th, "sessions": bool(rows and meta), "tz": tz,
           "items": {e.item for e in out if e.item is not None}}
    with _LOCK:
        _TABLES[lib] = (key, got)
    return got


# ---------------------------------------------------------------- reading a request
def _query(body):
    """-> (action or None, {dimension: value}); Refused for anything that is not the app's request."""
    if not isinstance(body, dict):
        raise Refused("That is not a request the tracker reads.")
    action = body.get("action")
    if action is not None and action not in ACTIONS:
        raise Refused("That is not something the tracker counts.")
    raw = body.get("filters") or {}
    if not isinstance(raw, dict) or set(raw) - set(DIMS):
        raise Refused("That filter is not one the tracker has.")
    f = {}
    for k, v in raw.items():
        if k in ("weekday", "hour"):
            if isinstance(v, bool) or not isinstance(v, int) or not 0 <= v <= (6 if k == "weekday" else 23):
                raise Refused("That filter is not one the tracker has.")
        elif not isinstance(v, str) or not v or len(v) > TEXT:
            raise Refused("That filter is not one the tracker has.")
        f[k] = v
    return action, f


def _fails(e, f):
    """The dimensions of the filter this event does not pass."""
    bad = []
    if "platform" in f and e.platform != f["platform"]:
        bad.append("platform")
    if "source_kind" in f and e.skind != f["source_kind"]:
        bad.append("source_kind")
    if "theme_id" in f and e.topic != f["theme_id"]:
        bad.append("theme_id")
    if "media_kind" in f and e.media != f["media_kind"]:
        bad.append("media_kind")
    if "creator" in f and e.channel != f["creator"]:
        bad.append("creator")
    if "weekday" in f and e.wd != f["weekday"]:
        bad.append("weekday")
    if "hour" in f and e.hour != f["hour"]:
        bad.append("hour")
    return bad


def _today(now, tz):
    return now.astimezone(ZoneInfo(tz)).date().toordinal()


def _key(o):
    return date.fromordinal(o).isoformat()


def _short(o):
    d = date.fromordinal(o)
    return f"{d.day} {d:%b} {d.year}"


def _sunday(o):
    return o - (date.fromordinal(o).weekday() + 1) % 7


def _plural(n, one, many=None):
    return f"{n:,} {one if n == 1 else (many or one + 's')}"


# ---------------------------------------------------------------- the sums
def _parts(evs, key, label):
    counts = {}
    for e in evs:
        k = key(e)
        counts[k] = counts.get(k, 0) + 1
    return [{"id": k, "label": label(k), "count": n} for k, n in sorted(counts.items(), key=lambda kv: -kv[1])]


def _platform_name(p):
    return PLATFORM_NAMES.get(p, str(p).capitalize())


def _split(evs):
    return {"platform": _parts(evs, lambda e: e.platform, _platform_name),
            "source_kind": _parts(evs, lambda e: e.skind, lambda k: SOURCE_KIND_NAMES.get(k, k))}


def _tell_apart(bars):
    """mvp85 (app-branch T-B1): two bars never read the same. Themes are told apart by id, so two can carry one
    name; the smaller one says which it is by its place ("Name (2)"). The larger keeps the plain name."""
    seen = {}
    for bar in bars:
        n = seen[bar["label"]] = seen.get(bar["label"], 0) + 1
        if n > 1:
            bar["label"] = f"{bar['label']} ({n})"


def _bars(evs, key, label, trend_end=None):
    groups = {}
    for e in evs:
        k = key(e)
        if k is not None:
            groups.setdefault(k, []).append(e)
    trend = None
    if trend_end is not None:                          # each group's share of the last 91 days against the 91 before
        recent, before = {}, {}
        for k, lst in groups.items():
            for e in lst:
                if e.day >= trend_end - 91:
                    recent[k] = recent.get(k, 0) + 1
                elif e.day >= trend_end - 182:
                    before[k] = before.get(k, 0) + 1
        tr, tb = sum(recent.values()) or 1, sum(before.values()) or 1
        trend = {}
        for k in groups:
            r, b = recent.get(k, 0) / tr, before.get(k, 0) / tb
            trend[k] = "new" if not b and r else "rising" if r > b * 1.35 and r > 0.02 else \
                "fading" if r < b * 0.65 else "steady"
    out = []
    for k, lst in sorted(groups.items(), key=lambda kv: -len(kv[1])):
        bar = {"id": k, "label": label(k), "count": len(lst), "split": _split(lst)}
        if trend is not None:
            bar["trend"] = trend[k]
        out.append(bar)
    return out


def _sources_in(evs, adding):
    spans = {}
    for e in evs:
        s = spans.get(e.platform)
        spans[e.platform] = (min(s[0], e.day), max(s[1], e.day)) if s else (e.day, e.day)
    out = [{"platform": p, "label": _platform_name(p), "status": "ready", "from": _key(a), "to": _key(b)}
           for p, (a, b) in sorted(spans.items(), key=lambda kv: kv[1][0])]
    return out + [{"platform": p, "label": _platform_name(p), "status": "adding"} for p in adding if p not in spans]


def stats(tab, body, now, adding=(), title_of=None):
    evs, th = tab["events"], tab["themes"]
    action, f = _query(body)
    today = _today(now, tab["tz"])
    rng = body.get("range", "last_12_months")
    if rng == "last_12_months":
        lo, hi = today - 364, today
    elif rng == "all":
        lo, hi = (evs[0].day if evs else today - 364), today
    elif isinstance(rng, str) and rng.isdigit() and 1990 <= int(rng) <= date.fromordinal(today).year:
        lo, hi = date(int(rng), 1, 1).toordinal(), min(date(int(rng), 12, 31).toordinal(), today)
    else:
        raise Refused("That is not a range the tracker has.")
    lo = _sunday(lo)                                   # whole weeks, Sunday to Saturday, for the heatmap
    shown, without = [], {d: [] for d in DIMS}
    for e in evs:
        if e.day < lo or e.day > hi or (action and e.action != action):
            continue
        bad = _fails(e, f)
        if not bad:
            shown.append(e)
            for d in DIMS:
                without[d].append(e)
        elif len(bad) == 1:                            # each breakdown leaves out its own filter
            without[bad[0]].append(e)
    heat = [0] * max(0, hi - lo + 1)
    for e in shown:
        heat[e.day - lo] += 1
    busiest, streak, run = None, (0, -1, -1), 0
    for i, n in enumerate(heat):
        if n > 0 and (busiest is None or n > busiest["count"]):
            busiest = {"date": _key(lo + i), "count": n}
        run = run + 1 if n > 0 else 0
        if run > streak[0]:
            streak = (run, i - run + 1, i)
    kinds = [{"kind": k, "count": n} for k in MEDIA for n in [sum(1 for e in shown if e.media == k)] if n]

    def topic_name(k):
        return (th.shown(int(k)) if th is not None else None) or "Other"

    def week_bar(d):
        return {"id": str(d), "label": WEEKDAYS[d][:3], "count": 0, "split": {"platform": [], "source_kind": []}}

    def hour_bar(h):
        return {"id": str(h), "label": f"{h:02d}:00", "count": 0, "split": {"platform": [], "source_kind": []}}

    topics = _bars(without["theme_id"], lambda e: e.topic, topic_name, hi + 1)[:BARS_MOST]
    _tell_apart(topics)
    channels = _bars(without["creator"], lambda e: e.channel, lambda k: k, hi + 1)[:BARS_MOST]
    wd = {b["id"]: b for b in _bars(without["weekday"], lambda e: str(e.wd), lambda k: WEEKDAYS[int(k)][:3])}
    hr = {b["id"]: b for b in _bars(without["hour"], lambda e: str(e.hour), lambda k: f"{int(k):02d}:00")}

    title_of = title_of or (lambda item: "")
    records = []
    if busiest:
        records.append({"id": "busiest", "label": "Most in one day", "value": f"{busiest['count']:,}",
                        "detail": _short(date.fromisoformat(busiest["date"]).toordinal()), "date": busiest["date"]})
    if streak[0] > 1:
        records.append({"id": "streak", "label": "Longest streak", "value": _plural(streak[0], "day"),
                        "detail": f"{_short(lo + streak[1])} to {_short(lo + streak[2])}"})
    watched = _parts([e for e in shown if e.channel and e.action == "watched"], lambda e: e.channel, lambda k: k)
    if watched:
        records.append({"id": "channel", "label": "Most-watched channel", "value": watched[0]["label"],
                        "detail": _plural(watched[0]["count"], "watch", "watches")})
    seen = {}
    for e in shown:
        if e.action == "watched" and e.item and not e.private:
            seen[e.item] = seen.get(e.item, 0) + 1
    if seen:
        item, n = max(seen.items(), key=lambda kv: kv[1])
        if n > 1:
            records.append({"id": "rewatched", "label": "Most rewatched", "value": f"{n} times",
                            "detail": title_of(item)})
    if shown:
        first = shown[0]
        records.append({"id": "oldest", "label": "Oldest record here", "value": _short(first.day),
                        "detail": "A friend’s post" if first.friend else "A private item" if first.private
                        else title_of(first.item), "date": _key(first.day)})
    deep, cur = (0, None, 0), (0, None, 0)             # the longest run on one topic within one estimated session
    prev = None
    gap = SES.PARAMS["gap_minutes"] * 60
    for e in shown:
        same = prev is not None and e.t - prev <= gap
        cur = (cur[0] + 1, cur[1], cur[2]) if same and e.topic is not None and e.topic == cur[1] else (1, e.topic, e.day)
        if cur[1] is not None and cur[0] > deep[0]:
            deep = cur
        prev = e.t
    if deep[0] > 2:
        records.append({"id": "rabbit-hole", "label": "Deepest rabbit hole", "value": f"{deep[0]} in a row",
                        "detail": f"{topic_name(deep[1])}, {_short(deep[2])}", "date": _key(deep[2]),
                        "estimated": True})
    return {
        "from": _key(lo), "to": _key(hi), "basis": "export",
        "years": sorted({date.fromordinal(e.day).year for e in evs}, reverse=True),
        "sources_in": _sources_in(evs, adding),
        "headline": {"total": len(shown), "kinds": kinds, "days_active": sum(1 for n in heat if n),
                     "longest_streak": ({"days": streak[0], "from": _key(lo + streak[1]), "to": _key(lo + streak[2])}
                                        if streak[0] else {"days": 0}),
                     "busiest_day": busiest, "est_minutes": round(sum(e.minutes for e in shown))},
        "heatmap": heat,
        "bars": {"topics": {"status": "ready", "data": topics} if th is not None
                 else {"status": "pending", "reason": TOPICS_PENDING},
                 "channels": {"status": "ready", "data": channels},
                 "weekdays": [wd.get(str(d)) or week_bar(d) for d in WEEK_ORDER],
                 "hours": [hr.get(str(h)) or hour_bar(h) for h in range(24)]},
        "sources": {"platforms": _parts(without["platform"], lambda e: e.platform, _platform_name),
                    "kinds": _parts(without["source_kind"], lambda e: e.skind,
                                    lambda k: SOURCE_KIND_NAMES.get(k, k))},
        "records": {"status": "ready", "data": records} if tab["sessions"]
        else {"status": "pending", "reason": RECORDS_PENDING},
    }


def day(tab, body, item_of, list_private=False):
    """What was consumed on one day: a friend's post and a private item as counts only. `list_private` (their own
    setting; app-branch H-B6, F31): a private item is listed too, marked, with no topic and no channel."""
    action, f = _query({k: v for k, v in body.items() if k in ("action", "filters")} if isinstance(body, dict)
                       else body)
    try:
        d = date.fromisoformat(str(body.get("date"))).toordinal()
    except ValueError:
        raise Refused("That is not a day.") from None
    th = tab["themes"]
    that = [e for e in tab["events"] if e.day == d and (not action or e.action == action) and not _fails(e, f)]
    items = []
    for e in that:
        if e.friend or (e.private and not list_private) or len(items) >= DAY_ITEMS:
            continue
        got = item_of(e.item)
        if got is None:
            continue
        one = {"id": f"{e.item}@{int(e.t)}-{e.action}",
               "at": datetime.fromtimestamp(e.t, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
               "title": got["title"], "platform": e.platform, "media_kind": e.media, "action": e.action}
        if e.topic is not None and th is not None and th.shown(int(e.topic)):
            one["topic"] = th.shown(int(e.topic))
            one["theme_id"] = str(int(e.topic))     # mvp85 (app-branch T-B3): as the bars name it
        if e.channel:
            one["channel"] = e.channel
        if got.get("url"):
            one["url"] = got["url"]
        if e.private:
            one["private"] = True
        items.append(one)
    return {"date": _key(d), "total": len(that), "friends": sum(1 for e in that if e.friend),
            "private": sum(1 for e in that if e.private), "items": items}


def trends(tab, body, now):
    action, f = _query({k: v for k, v in body.items() if k in ("action", "filters")} if isinstance(body, dict)
                       else body)
    period = body.get("period", "all")
    if period not in PERIODS:
        raise Refused("That is not a period the tracker has.")
    evs = tab["events"]
    today, span = _today(now, tab["tz"]), PERIODS[period]
    lo = today - (span - 1) if span else (evs[0].day if evs else today - 364)
    matching = [e for e in evs if (not action or e.action == action) and not _fails(e, f)]
    shown = [e for e in matching if lo <= e.day <= today]
    daily = [[0, 0.0] for _ in range(today - lo + 1)]
    months = {}
    d = date.fromordinal(lo).replace(day=1)
    while d.toordinal() <= today:
        months[d.strftime("%Y-%m")] = []
        d = (d + timedelta(days=32)).replace(day=1)
    for e in shown:
        daily[e.day - lo][0] += 1
        daily[e.day - lo][1] += e.minutes
        months[date.fromordinal(e.day).strftime("%Y-%m")].append(e)
    daily = [{"count": n, "minutes": round(m)} for n, m in daily]
    years = []
    for i, one in enumerate(daily):
        y = date.fromordinal(lo + i).year
        if not years or years[-1]["year"] != y:
            years.append({"year": y, "count": 0, "minutes": 0, "days_active": 0, "days": 0})
        row = years[-1]
        row["count"] += one["count"]
        row["minutes"] += one["minutes"]
        row["days"] += 1
        row["days_active"] += 1 if one["count"] else 0
    most = max([one["count"] for one in daily], default=0)
    step = 5 if most <= 40 else 10 if most <= 100 else 25
    hist = [{"label": "0", "days": sum(1 for one in daily if not one["count"])}]
    a = 1
    while a <= most:                                   # nothing, then steps of 5, 10 or 25
        b = step - 1 if a == 1 else a + step - 1
        hist.append({"label": str(a) if a == b else f"{a}–{b}",
                     "days": sum(1 for one in daily if a <= one["count"] <= b)})
        a = step if a == 1 else a + step
    previous = None
    if span:
        before = [e for e in matching if lo - span <= e.day < lo]
        previous = {"count": len(before), "minutes": round(sum(e.minutes for e in before))}
    return {"from": _key(lo), "to": _key(today), "daily": daily,
            "months": [{"month": m, "count": len(lst), "minutes": round(sum(e.minutes for e in lst)),
                        "split": _split(lst)} for m, lst in months.items()],
            "years": years, "histogram": hist, "previous": previous}


# ---------------------------------------------------------------- one op, as the app asks it
OPS = ("history_stats", "history_day", "history_trends")


def answer(bot, person, op, body, now=None):
    """-> the op's envelope: {"data", "evidence", "meta"}. Reads only."""
    from . import importjob as IJ
    from .brain import names as N
    if op not in OPS:
        raise Refused("That is not something the tracker answers.", 404)
    if not isinstance(body, dict):
        raise Refused("That is not a request the tracker reads.")
    if not person.get("library"):
        raise Refused("Nothing has been imported yet.", 409)
    now = now or bot.clock()
    lib = N.Lib(bot, person)
    tab = private(table(bot, person), lib.is_visible)
    view = lib.view

    def item_of(item):
        it = view.items.get(item)
        if it is None:
            return None
        url = str(it.url or "")
        return {"title": (it.first_line or "Untitled")[:160],
                "url": url[:2000] if url.lower().startswith(("https://", "http://")) else None}

    if op == "history_stats":
        adding = sorted({s for i in IJ.view(bot.store, person["handle"]) if i.get("working") for s in i["sources"]})
        data = stats(tab, body, now, adding, lambda item: (item_of(item) or {}).get("title") or "")
    elif op == "history_day":
        from . import appsettings as AS
        data = day(tab, body, item_of, AS.get(bot.store, person["handle"], "listPrivate"))
    else:
        data = trends(tab, body, now)
    return {"data": data, "evidence": [],
            "meta": {"processor_version": f"{VERSION}+{SES.VERSION}", "timezone": tab["tz"],
                     "minutes": "estimated", "basis": "export"}}
