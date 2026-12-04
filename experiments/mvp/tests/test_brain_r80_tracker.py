"""mvp80 (plan B5; A-046): the tracker's three read-only ops over a made-up library. Counting only: no model."""
import json
import os
import sys
from datetime import date, datetime, timezone

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import app, call  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402


def TR():
    from mvp import tracker
    return tracker


@pytest.fixture()
def tr(app):
    from mvp import sessions as SES
    person = app["bot"].store.person(H)
    SES.build(person["library"], person.get("timezone") or "UTC")
    TR()._TABLES.clear()
    return dict(app, person=person, SES=SES)


def ask(d, op, **body):
    code, _h, raw = call(d, f"/app/tracker/{op}", body)
    got = json.loads(raw)
    return code, (got["data"] if code == 200 else got)


def stats(d, rng="all", **more):
    code, got = ask(d, "history_stats", range=rng, filters=more.pop("filters", {}), **more)
    assert code == 200, got
    return got


def test_the_stats_are_whole_in_the_apps_shape_and_every_part_has_its_label(tr):
    code, _h, raw = call(tr, "/app/tracker/history_stats", {"range": "all", "filters": {}})
    env = json.loads(raw)
    assert code == 200 and set(env) == {"data", "evidence", "meta"} and env["meta"]["minutes"] == "estimated"
    s = env["data"]
    acts = [e for e in tr["SES"].events(tr["bot"].view(tr["person"]["library"])) if e[2] in TR().ACTION]
    assert s["headline"]["total"] == len(acts) == sum(s["heatmap"]) > 0
    lo, hi = date.fromisoformat(s["from"]), date.fromisoformat(s["to"])
    assert len(s["heatmap"]) == (hi - lo).days + 1 and lo.weekday() == 6            # whole weeks from a Sunday
    assert s["headline"]["days_active"] == sum(1 for n in s["heatmap"] if n)
    assert sum(k["count"] for k in s["headline"]["kinds"]) == s["headline"]["total"]
    assert s["headline"]["busiest_day"]["count"] == max(s["heatmap"])
    assert [b["label"] for b in s["bars"]["weekdays"]] == ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    assert [b["label"] for b in s["bars"]["hours"]] == [f"{h:02d}:00" for h in range(24)]
    assert sum(b["count"] for b in s["bars"]["weekdays"]) == sum(b["count"] for b in s["bars"]["hours"]) == len(acts)
    assert s["bars"]["topics"]["status"] == s["bars"]["channels"]["status"] == s["records"]["status"] == "ready"
    for bar in s["bars"]["topics"]["data"] + s["bars"]["channels"]["data"] + s["bars"]["weekdays"]:
        assert bar["label"] and set(bar["split"]) == {"platform", "source_kind"}
        assert all(p["label"] and p["count"] for p in bar["split"]["platform"] + bar["split"]["source_kind"])
    assert all(b["trend"] in ("new", "rising", "steady", "fading") for b in s["bars"]["topics"]["data"])
    assert {p["label"] for p in s["sources"]["platforms"]} == {"YouTube", "Instagram"}
    assert all(p["label"] for p in s["sources"]["kinds"]) and s["years"] == sorted(s["years"], reverse=True)
    assert {r["id"] for r in s["records"]["data"]} >= {"busiest", "streak", "oldest"}
    assert all(src["status"] == "ready" and src["label"] for src in s["sources_in"])


def test_the_trackers_minutes_are_the_history_pages_minutes(tr):
    s = stats(tr)
    code, _h, raw = call(tr, "/app/history/sessions?limit=50")
    sessions, nxt = json.loads(raw)["sessions"], json.loads(raw)["next"]
    while nxt:
        more = json.loads(call(tr, f"/app/history/sessions?limit=50&cursor={nxt}")[2])
        sessions, nxt = sessions + more["sessions"], more["next"]
    total = sum(x["duration"]["minutes"] for x in sessions)
    assert abs(s["headline"]["est_minutes"] - total) <= max(2, 0.02 * total), (s["headline"]["est_minutes"], total)


def test_a_filter_narrows_everything_but_its_own_breakdown_and_a_bad_one_is_refused(tr):
    whole = stats(tr)
    ig = stats(tr, filters={"platform": "instagram"})
    assert 0 < ig["headline"]["total"] < whole["headline"]["total"]
    assert ig["sources"]["platforms"] == whole["sources"]["platforms"]              # the pick can still be changed
    assert {p["id"] for p in ig["sources"]["kinds"]} == {"social"}
    assert all(p["id"] == "instagram" for b in ig["bars"]["weekdays"] for p in b["split"]["platform"])
    topic = whole["bars"]["topics"]["data"][0]
    one = stats(tr, filters={"theme_id": topic["id"]})
    assert one["headline"]["total"] == topic["count"] and one["bars"]["topics"]["data"] == whole["bars"]["topics"]["data"]
    liked = stats(tr, action="liked")
    assert liked["headline"]["total"] < whole["headline"]["total"]
    wd = stats(tr, filters={"weekday": 1, "hour": 20})
    assert wd["headline"]["total"] <= next(b for b in whole["bars"]["weekdays"] if b["id"] == "1")["count"]
    for bad in ({"range": "soon"}, {"range": "all", "filters": {"colour": "red"}}, {"range": "all", "action": "seen"},
                {"range": "all", "filters": {"weekday": 9}}, {"range": "all", "filters": {"hour": True}}):
        code, got = ask(tr, "history_stats", **bad)
        assert code == 400 and got["error"], bad
    assert call(tr, "/app/tracker/history_everything", {})[0] in (403, 404)       # no such op
    assert ask(tr, "history_stats", range="2999")[0] == 400                     # a year still to come
    y = stats(tr, rng="2025")
    assert y["to"] == "2025-12-31" and y["from"] <= "2025-01-01" and y["headline"]["total"] < whole["headline"]["total"]


def test_a_day_lists_what_was_consumed_and_only_counts_a_friends_post_and_a_private_item(tr, monkeypatch):
    s = stats(tr)
    busiest = s["headline"]["busiest_day"]
    code, d = ask(tr, "history_day", date=busiest["date"], range="all", filters={})
    assert code == 200 and d["total"] == busiest["count"] == len(d["items"]) and d["friends"] == d["private"] == 0
    assert [i["at"] for i in d["items"]] == sorted(i["at"] for i in d["items"])
    for i in d["items"]:
        assert i["title"] and i["url"].startswith("https://") and i["action"] in TR().ACTIONS and i["media_kind"]
    assert all(("theme_id" in i) == ("topic" in i) for i in d["items"])            # mvp85 (T-B3)
    hidden = d["items"][0]["id"].split("@")[0]
    from mvp.brain import names as N
    real = N.Lib.is_visible
    monkeypatch.setattr(N.Lib, "is_visible", lambda self, i: i != hidden and real(self, i))
    view = tr["bot"].view(tr["person"]["library"])
    at = datetime.fromisoformat(d["items"][0]["at"].replace("Z", "+00:00")).isoformat()
    monkeypatch.setattr(view, "friend_events", list(view.friend_events) + [("fr_x", "share_friend", at, "instagram", "reel")])
    assert hidden not in call(tr, "/app/tracker/history_day", {"date": busiest["date"]})[2]   # hidden at once: no rebuild
    assert d["items"][0]["title"] not in json.dumps(stats(tr))
    tr["SES"].build(tr["person"]["library"], tr["person"].get("timezone") or "UTC", view=view)
    code, d2 = ask(tr, "history_day", date=busiest["date"], range="all", filters={})
    assert d2["total"] == d["total"] + 1 and d2["friends"] == 1 and d2["private"] >= 1
    assert len(d2["items"]) == d2["total"] - d2["friends"] - d2["private"]
    raw = json.dumps(d2) + json.dumps(stats(tr))
    assert hidden not in raw and d["items"][0]["title"] not in raw and "fr_x" not in raw
    assert ask(tr, "history_day", date="yesterday", filters={})[0] == 400
    tr["SES"].build(tr["person"]["library"], "UTC")                     # the library is shared by the tests


def test_the_trends_add_up_and_have_the_span_before(tr):
    s = stats(tr)
    code, t = ask(tr, "history_trends", period="all", filters={})
    assert code == 200 and t["previous"] is None
    assert sum(x["count"] for x in t["daily"]) == sum(m["count"] for m in t["months"]) == s["headline"]["total"]
    assert sum(y["count"] for y in t["years"]) == s["headline"]["total"]
    assert sum(y["days"] for y in t["years"]) == len(t["daily"]) == sum(h["days"] for h in t["histogram"])
    assert t["histogram"][0]["label"] == "0" and [m["month"] for m in t["months"]] == sorted(m["month"] for m in t["months"])
    assert all(set(m["split"]) == {"platform", "source_kind"} for m in t["months"])
    code, m = ask(tr, "history_trends", period="last_3_months", filters={"platform": "youtube"})
    assert code == 200 and len(m["daily"]) == 91 and set(m["previous"]) == {"count", "minutes"}
    assert ask(tr, "history_trends", period="last_decade", filters={})[0] == 400


def test_days_and_hours_are_the_persons_own_and_what_is_not_built_yet_says_so(tr):
    import shutil
    bot = tr["bot"]
    utc = stats(tr)
    bot.store.x("UPDATE people SET timezone=? WHERE handle=?", ("Asia/Tokyo", H))
    tokyo = stats(tr)
    assert tokyo["headline"]["total"] == utc["headline"]["total"]
    assert [b["count"] for b in tokyo["bars"]["hours"]] != [b["count"] for b in utc["bars"]["hours"]]
    assert json.loads(call(tr, "/app/tracker/history_stats", {"range": "all"})[2])["meta"]["timezone"] == "Asia/Tokyo"
    shutil.rmtree(tr["SES"].folder(tr["person"]["library"]))
    tr["SES"]._CACHE.clear()
    bare = stats(tr)
    assert bare["records"] == {"status": "pending", "reason": TR().RECORDS_PENDING}
    assert bare["headline"]["total"] == utc["headline"]["total"] and bare["headline"]["est_minutes"] > 0
    from mvp import themes as T
    real = T.load
    T.load = lambda lib: None
    try:
        TR()._TABLES.clear()
        assert stats(tr)["bars"]["topics"] == {"status": "pending", "reason": TR().TOPICS_PENDING}
    finally:
        T.load = real
    tr["SES"].build(tr["person"]["library"], "UTC")


def test_nothing_is_asked_of_a_model_and_nothing_is_written(tr):
    bot = tr["bot"]
    runs = bot.store.q("SELECT COUNT(*) AS n FROM runs")[0]["n"]
    for op, body in (("history_stats", {"range": "last_12_months"}), ("history_trends", {"period": "all"}),
                     ("history_day", {"date": "2026-10-05"})):
        assert ask(tr, op, **body)[0] == 200
    assert bot.store.q("SELECT COUNT(*) AS n FROM runs")[0]["n"] == runs
    assert "tracker" in json.loads(call(tr, "/app/status")[2])["serves"]
    assert TR()._TABLES
    bot.store.delete_person_data(H)                                     # their history is not kept in memory
    assert TR()._TABLES == {}
