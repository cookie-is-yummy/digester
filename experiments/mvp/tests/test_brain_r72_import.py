"""mvp72 (step 6; A-038): an import as one job of stages; sessions estimated from the export's times; the two
sources as the app's plugins. Synthetic exports, fake builds and fake stages only: no network, no model."""
import json
import os
import sys

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))



class _Now:
    """The module as it is loaded NOW: the env fixture loads the mvp modules afresh for each test."""

    def __init__(self, name):
        self._name = name

    def __getattr__(self, attr):
        import importlib
        return getattr(importlib.import_module(self._name), attr)


IJ, SES = _Now("mvp.importjob"), _Now("mvp.sessions")
from mvp.tests.test_mvp import compose_picks, env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import ORIGIN, app  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import req  # noqa: E402
from mvp.tests.test_review_privacy import _lib  # noqa: E402
from mvp.tests.test_slice2 import H  # noqa: E402
from mvp.tests.test_slice5 import drop, fake_prepare, fresh  # noqa: E402,F401


def stages_of(bot, n=0):
    return {s["id"]: s for s in IJ.view(bot.store, H)[n]["stages"]}


def later(**fns):
    """Fake later stages: each records that it ran; one given here replaces the plain one."""
    ran = []

    def plain(name):
        def fn(ctx):
            ran.append(name)
            ctx.progress(1, 2)
            return {"done": 2, "total": 2, "cost": 0.01 if name == "video_text" else 0.0}
        return fn
    out = {name: plain(name) for name in IJ.LATER_STAGES}
    out.update(fns)
    return out, ran


def refresher(fresh, stages):
    from mvp.refresh import Refresher
    fresh["bot"].refresher = Refresher(fresh["bot"], prepare=fake_prepare(), background=False, settle_seconds=0,
                                       stages=stages)
    return fresh["bot"]


# ---------------------------------------------------------------- the staged job
def test_an_import_is_one_job_whose_stages_each_say_progress_cost_and_time(fresh):
    stages, ran = later()
    bot = refresher(fresh, stages)
    drop(fresh, fresh["ig_zip"])
    assert bot.refresher.poll() == 1
    one = IJ.view(bot.store, H)[0]
    assert one["status"] == "done" and one["working"] is False and one["sources"] == ["instagram"]
    assert [s["id"] for s in one["stages"]] == [n for n, _ in IJ.STAGES]
    assert all(s["status"] == "done" and "seconds" in s for s in one["stages"])
    assert ran == list(IJ.LATER_STAGES)                         # in order, after the switch
    got = {s["id"]: s for s in one["stages"]}
    assert got["vectors"]["costUsd"] == pytest.approx(0.0123) and got["vectors"]["estimateUsd"] is not None
    assert got["video_text"]["costUsd"] == 0.01 and got["video_text"]["done"] == 2
    assert one["costUsd"] == pytest.approx(0.0223) and one["newItems"] > 0
    assert got["read"]["done"] == got["read"]["total"] > 0


def test_a_later_stage_that_fails_or_is_skipped_stops_nothing_and_leaves_the_import_done(fresh):
    def boom(ctx):
        raise KeyError("a caption that must never reach a note")

    def skip(ctx):
        raise IJ.Skip("no YouTube key is set")
    stages, ran = later(video_info=skip, privacy=boom)
    bot = refresher(fresh, stages)
    drop(fresh, fresh["ig_zip"])
    bot.refresher.poll()
    got = stages_of(bot)
    assert got["video_info"]["status"] == "skipped" and \
        got["video_info"]["note"] == "YouTube details are not set up on this server"      # (mvp87: worded for them)
    assert got["privacy"]["status"] == "failed" and got["privacy"]["note"] == IJ.STOPPED
    assert "caption" not in json.dumps(IJ.view(bot.store, H))
    assert ran == ["video_text", "themes", "sessions"]
    assert IJ.view(bot.store, H)[0]["status"] == "done"
    assert bot.store.person(H)["library"] != str(fresh["lib"])    # they are on the new library all the same


def test_an_import_that_is_refused_closes_its_stages_and_runs_none_of_the_later_ones(fresh, tmp_path):
    stages, ran = later()
    bot = refresher(fresh, stages)
    bad = tmp_path / "notes.zip"
    import zipfile
    with zipfile.ZipFile(bad, "w") as z:
        z.writestr("hello.txt", "not an export")
    drop(fresh, str(bad))
    bot.refresher.poll()
    one = IJ.view(bot.store, H)[0]
    assert one["status"] != "done" and ran == [] and one["working"] is False
    assert {s["status"] for s in one["stages"]} <= {"done", "failed", "skipped"}
    assert all(s["status"] == "skipped" for s in one["stages"] if s["id"] in IJ.LATER_STAGES)


def test_a_refresher_given_its_own_build_runs_no_later_stage_unless_given_them(fresh):
    bot = fresh["bot"]                                             # the fixture's: prepare=fake, no stages
    assert bot.refresher.stages == {}
    drop(fresh, fresh["ig_zip"])
    bot.refresher.poll()
    assert set(stages_of(bot)) == set(IJ.IMPORT_STAGES)


def test_the_real_stages_are_the_default_only_for_the_real_build_and_can_be_switched_off(fresh, monkeypatch):
    from mvp.refresh import Refresher
    assert set(Refresher(fresh["bot"]).stages) == set(IJ.LATER_STAGES)
    monkeypatch.setenv("MVP_IMPORT_STAGES", "0")
    assert Refresher(fresh["bot"]).stages == {}


def test_a_stage_never_runs_for_a_library_the_person_no_longer_uses_or_a_person_who_left(fresh):
    stages, ran = later()
    bot = refresher(fresh, stages)
    job = IJ.Job(bot.store, 77, H)
    IJ.run_later(bot, job, H, "/some/older/library", stages)
    assert ran == [] and {s["note"] for s in bot.store.stages(77).values()} == {"a newer library replaced this one"}
    IJ.run_later(bot, IJ.Job(bot.store, 78, "+19990000000"), "+19990000000", "/x", stages)
    assert ran == [] and bot.store.stages(78) == {}


def test_a_stage_a_stop_cut_off_is_marked_and_resume_runs_what_is_left(fresh):
    calls = {"n": 0}

    def once(ctx):
        calls["n"] += 1
        return {"done": 1, "total": 1}
    stages, ran = later(themes=once)
    bot = refresher(fresh, stages)
    drop(fresh, fresh["ig_zip"])
    bot.refresher.poll()
    imp = bot.store.imports_of(H, 1)[0]["id"]
    bot.store.stage_put(imp, H, "themes", status="running")
    bot.refresher.recovered = False
    bot.refresher.recover()
    assert stages_of(bot)["themes"]["status"] == "interrupted"
    bot.store.stage_put(imp, H, "sessions", status="pending")       # one that never began is cut off too
    bot.refresher.recovered = False
    bot.refresher.recover()
    assert stages_of(bot)["sessions"]["status"] == "interrupted"
    assert IJ.view(bot.store, H)[0]["working"] is False
    assert bot.refresher.resume(H, only=("themes",)) == imp
    assert calls["n"] == 2 and stages_of(bot)["themes"]["status"] == "done"


def test_a_paid_stage_is_refused_before_its_first_request_when_the_budget_has_no_room(fresh, monkeypatch):
    from mvp import config, llm
    bot = fresh["bot"]
    job = IJ.Job(bot.store, 5, H)
    ctx = IJ.Ctx(bot, job, "video_text", bot.store.person(H), bot.store.person(H)["library"])
    monkeypatch.setattr(llm, "spent_total", lambda libs: config.TOTAL_CAP_USD - 0.10)
    ctx.room(0.05)
    with pytest.raises(IJ.Skip, match="budget"):
        ctx.room(0.50)
    monkeypatch.setattr(llm, "spent_claude", lambda: config.CLAUDE_CAP_USD - 0.10)
    with pytest.raises(IJ.Skip, match="Claude"):
        IJ.Ctx(bot, job, "privacy", bot.store.person(H), "/x").room(0.50, claude=True)
    assert bot.store.stages(5)["video_text"]["estimate_usd"] == 0.5


def test_a_stages_progress_moves_while_its_own_job_runs(fresh):
    import time
    bot = fresh["bot"]
    ctx = IJ.Ctx(bot, IJ.Job(bot.store, 9, H), "video_text", bot.store.person(H), "/x")
    n = {"done": 0}
    with IJ.Ticking(ctx, lambda: n["done"], 10, every=0.02):
        for k in range(1, 8):
            n["done"] = k
            time.sleep(0.03)
        seen = bot.store.stages(9)["video_text"]
    assert 0 < seen["done"] <= 7 and seen["total"] == 10


def test_a_paid_stages_cap_follows_its_estimate_and_never_passes_the_room_left(fresh, monkeypatch):
    assert IJ.stage_cap(1.0, 0.20, 9.0) == 1.0          # a small job keeps the floor
    assert IJ.stage_cap(1.0, 4.00, 9.0) == 5.0          # a large one: its estimate and a quarter
    assert IJ.stage_cap(1.0, 4.00, 4.5) == 4.5          # never over what the budget has left
    assert IJ.stage_cap(1.0, None, 0.3) == 0.3
    from mvp import config, llm
    from mvp import videotext as VT
    bot = fresh["bot"]
    person = dict(bot.store.person(H), consent_version="mvp-consent-v1")
    monkeypatch.setenv("MVP_IMPORT_GOOGLE", "1")
    monkeypatch.setattr(llm, "spent_total", lambda libs: config.TOTAL_CAP_USD - 6.0)
    monkeypatch.setattr(VT, "plan", lambda lib, pick=None: {"to_read": 900, "est_total_usd": 4.0})
    monkeypatch.setattr(VT, "missing_keys", lambda: [])
    caps = []
    monkeypatch.setattr(VT, "run", lambda lib, cap=None, **k: caps.append(cap) or {"cost_usd": 3.9})
    ctx = IJ.Ctx(bot, IJ.Job(bot.store, 11, H), "video_text", person, person["library"])
    assert IJ.run_video_text(ctx)["cost"] == 3.9 and caps == [5.0]
    assert bot.store.stages(11)["video_text"]["estimate_usd"] == 4.0


def test_the_privacy_stage_asks_nothing_with_no_claude_key(fresh, monkeypatch):
    bot = fresh["bot"]
    person = dict(bot.store.person(H), consent_version="mvp-consent-v1+anthropic")
    from mvp import privacyread as PR
    monkeypatch.setattr(PR, "on", lambda: True)
    monkeypatch.setattr(PR, "run", lambda *a, **k: pytest.fail("it asked"))
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.delenv("DIGESTER_ANTHROPIC_API_KEY", raising=False)
    with pytest.raises(IJ.Skip, match="no Claude key"):
        IJ.run_privacy(IJ.Ctx(bot, IJ.Job(bot.store, 10, H), "privacy", person, person["library"]))


def test_the_privacy_stage_needs_their_yes_to_anthropic_and_the_switch(fresh, monkeypatch):
    bot = fresh["bot"]
    person = dict(bot.store.person(H), consent_version="v3")
    ctx = IJ.Ctx(bot, IJ.Job(bot.store, 6, H), "privacy", person, person["library"])
    monkeypatch.setenv("MVP_PRIVACY_AI", "1")
    from mvp import privacyread as PR
    if PR.on():
        with pytest.raises(IJ.Skip, match="consent"):
            IJ.run_privacy(ctx)
    monkeypatch.setattr(PR, "on", lambda: False)
    with pytest.raises(IJ.Skip, match="turned off"):
        IJ.run_privacy(ctx)


def test_real_stages_skip_in_plain_words_with_no_key_and_no_videos(fresh, monkeypatch):
    bot = fresh["bot"]
    person = bot.store.person(H)
    monkeypatch.delenv("YOUTUBE_API_KEY", raising=False)
    from mvp import videoinfo as VI
    ctx = IJ.Ctx(bot, IJ.Job(bot.store, 7, H), "video_info", person, person["library"])
    monkeypatch.setattr(VI, "plan", lambda lib: {"videos": 0, "already_fresh": 0})
    with pytest.raises(IJ.Skip, match="no YouTube videos"):
        IJ.run_video_info(ctx)
    monkeypatch.setattr(VI, "plan", lambda lib: {"videos": 3, "already_fresh": 0})
    monkeypatch.setattr("mvp.settings.secret", lambda name: None)
    with pytest.raises(IJ.Skip, match="no YouTube key"):
        IJ.run_video_info(ctx)


def test_the_video_stages_send_nothing_to_google_without_the_persons_yes_to_it(fresh, monkeypatch):
    bot = fresh["bot"]
    person = dict(bot.store.person(H), consent_version="mvp-consent-v1")
    from mvp import videoinfo as VI
    from mvp import videotext as VT
    asked = []
    monkeypatch.setattr(VI, "plan", lambda lib: {"videos": 3, "already_fresh": 0})
    monkeypatch.setattr(VI, "run", lambda *a, **k: asked.append("info"))
    monkeypatch.setattr(VT, "plan", lambda lib, pick=None: {"to_read": 2, "est_total_usd": 0.01})
    monkeypatch.setattr(VT, "missing_keys", lambda: [])
    monkeypatch.setattr(VT, "run", lambda *a, **k: asked.append("text") or {"cost_usd": 0.0})
    monkeypatch.setattr("mvp.settings.secret", lambda name: "test-key-not-real")
    monkeypatch.delenv("MVP_IMPORT_GOOGLE", raising=False)
    for name, fn in (("video_info", IJ.run_video_info), ("video_text", IJ.run_video_text)):
        with pytest.raises(IJ.Skip, match="no consent to Google"):
            fn(IJ.Ctx(bot, IJ.Job(bot.store, 8, H), name, person, person["library"]))
    assert asked == []
    bot.store.set_state(f"consent_video:{H}", "2026-12-01T10:00:00+00:00")
    ctx = IJ.Ctx(bot, IJ.Job(bot.store, 8, H), "video_text", person, person["library"])
    assert IJ.google_ok(ctx) is None
    assert IJ.run_video_text(ctx)["total"] == 2 and asked == ["text"]


def test_deleting_their_data_removes_the_stage_rows_and_the_sessions_they_sent(fresh):
    bot = fresh["bot"]
    bot.store.stage_put(3, H, "read", status="done")
    bot.store.app_session_put(H, "s1", "2026-01-01T10:00:00Z", "{}")
    bot.store.delete_person_data(H)
    assert bot.store.stages(3) == {} and bot.store.app_sessions(H) == []


# ---------------------------------------------------------------- estimated sessions
def yt(i, vid=None, dur=None):
    return {"id": i, "platform": "youtube", "source_url": f"https://www.youtube.com/watch?v={vid or i}",
            "caption": f"Video {i}", "interaction_kinds": ["watch"],
            "platform_data": {"video_id": vid or i, "media_kind": "video", "owner_name": "Chan",
                              **({"duration_s": dur} if dur else {})}}


def ig(i, rel="following", kind="reel"):
    return {"id": i, "platform": "instagram", "source_url": f"https://www.instagram.com/reel/{i}/",
            "caption": f"Reel {i}\nmore", "interaction_kinds": ["like"],
            "platform_data": {"owner_handle": "maker", "owner_relation": rel, "media_kind": kind}}


def at(minute, day=1):
    return f"2026-03-{day:02d}T{10 + minute // 60:02d}:{minute % 60:02d}:00+00:00"


def test_events_within_thirty_minutes_are_one_session_and_only_ids_and_times_are_stored(tmp_path):
    lib = str(tmp_path / "lib")
    _lib(lib, [yt("a", dur=600), yt("b", dur=1200), yt("c")],
         [{"item_id": "a", "kind": "watch", "at": at(0)}, {"item_id": "b", "kind": "watch", "at": at(4)},
          {"item_id": "c", "kind": "watch", "at": at(90)}, {"item_id": "a", "kind": "watch", "at": at(0)}])
    meta = SES.build(lib)
    assert meta["sessions"] == 2 and meta["events"] == 3 and meta["estimated"] is True
    rows, _ = SES.load(lib)
    assert [len(r["events"]) for r in rows] == [1, 2]             # newest first
    stored = open(os.path.join(SES.folder(lib), "sessions.jsonl")).read()
    assert "Video" not in stored and "youtube.com" not in stored and "minutes" not in stored
    assert all(r["id"].startswith("imp_") for r in rows)
    assert [r["id"] for r in SES.load(lib)[0]] == [r["id"] for r in rows]
    SES.build(lib)
    assert [r["id"] for r in SES.load(lib)[0]] == [r["id"] for r in rows]      # the same ids after a rebuild


def test_a_video_counts_to_its_length_or_the_next_one_and_the_last_for_half_capped(tmp_path):
    lib = str(tmp_path / "lib")
    _lib(lib, [yt("a", dur=600), yt("b", dur=1200), yt("c", dur=7200), yt("d")],
         [{"item_id": "a", "kind": "watch", "at": at(0)},      # 10 min long, next after 4 -> 4 (left part-way)
          {"item_id": "b", "kind": "watch", "at": at(4)},      # 20 min long, next after 25 -> 20 (watched whole)
          {"item_id": "d", "kind": "watch", "at": at(29)},     # unknown length, next after 3 -> 3
          {"item_id": "c", "kind": "watch", "at": at(32)}])    # last, 2 hours long -> half is 60, capped at 20
    SES.build(lib)
    rows, meta = SES.load(lib)
    from mvp.libview import LibraryView
    view = LibraryView(lib)
    rec = SES.record(rows[0], view, lambda i: True, {}, meta["act_rate"])
    assert rec["duration"] == {"minutes": 47.0, "estimated": True, "basis": rec["duration"]["basis"]}
    assert rec["source"] == "imported" and "Estimated from the times in your export" in rec["duration"]["basis"]
    assert "1 of unknown length" in rec["duration"]["basis"]
    got = {i["title"]: i for i in rec["items"]}
    assert got["Video a"]["progress"] == 0.4 and got["Video a"]["duration"] == "10:00"
    assert got["Video b"]["progress"] == 1.0 and got["Video c"]["duration"] == "2:00:00"
    assert "progress" not in got["Video d"] and got["Video d"]["source"] == "Chan"
    assert len({i["id"] for i in rec["items"]}) == 4


def test_a_like_of_the_same_video_does_not_cut_it_short(tmp_path):
    lib = str(tmp_path / "lib")
    _lib(lib, [yt("a", dur=600), yt("b", dur=300)],
         [{"item_id": "a", "kind": "watch", "at": at(0)}, {"item_id": "a", "kind": "like", "at": at(1)},
          {"item_id": "b", "kind": "watch", "at": at(12)}, {"item_id": "b", "kind": "like", "at": at(13)}])
    SES.build(lib)
    rows, meta = SES.load(lib)
    from mvp.libview import LibraryView
    rec = SES.record(rows[0], LibraryView(lib), lambda i: True, {}, meta["act_rate"])
    # a: its whole 10 minutes (not the 1 minute to its like); b: the last one, half of 5 (its like is no next event)
    assert rec["duration"]["minutes"] == 12.5
    assert [i["progress"] for i in rec["items"]] == [1.0, 0.5]


def test_a_long_last_video_counts_until_the_next_session_began_when_that_was_sooner(tmp_path):
    lib = str(tmp_path / "lib")
    _lib(lib, [yt("long", dur=3600), yt("b", dur=300)],
         [{"item_id": "long", "kind": "watch", "at": at(0)}, {"item_id": "b", "kind": "watch", "at": at(45)}])
    assert SES.build(lib)["sessions"] == 2                        # 45 minutes apart: two sessions
    rows, meta = SES.load(lib)
    from mvp.libview import LibraryView
    view = LibraryView(lib)
    alone = SES.record(rows[1], view, lambda i: True, {}, meta["act_rate"])
    known = SES.record(rows[1], view, lambda i: True, {}, meta["act_rate"], until=45 * 60)
    far = SES.record(rows[1], view, lambda i: True, {}, meta["act_rate"], until=5 * 3600)
    assert alone["duration"]["minutes"] == 20.0 and far["duration"]["minutes"] == 20.0     # half, capped
    assert known["duration"]["minutes"] == 45.0 and "until your next session began" in known["duration"]["basis"]
    assert known["items"][0]["progress"] == 0.75


def test_the_rate_counts_only_likes_made_while_the_export_listed_what_was_seen(tmp_path):
    lib = str(tmp_path / "lib")
    items = [ig(f"v{k}") for k in range(200)] + [ig(f"old{k}") for k in range(300)]
    inter = [{"item_id": f"v{k}", "kind": "view", "at": at(k % 50, 10 + k // 50)} for k in range(200)]
    inter += [{"item_id": f"v{k}", "kind": "like", "at": at(k % 50, 10 + k // 50)} for k in range(0, 200, 10)]
    inter += [{"item_id": f"old{k}", "kind": "like", "at": f"2024-01-{1 + k % 28:02d}T10:00:00+00:00"}
              for k in range(300)]                                   # years of likes; the seen list is a window
    _lib(lib, items, inter)
    rate = SES.build(lib)["act_rate"]
    assert rate == {"value": 0.1, "basis": "own", "seen": 200, "acts": 20}


def test_a_length_past_its_thirty_days_is_simply_unknown_when_the_session_is_served(tmp_path):
    lib = str(tmp_path / "lib")
    item = yt("a")
    _lib(lib, [item, yt("b")], [{"item_id": "a", "kind": "watch", "at": at(0)},
                                {"item_id": "b", "kind": "watch", "at": at(20)}])
    SES.build(lib)
    rows, meta = SES.load(lib)
    from mvp.libview import LibraryView
    view = LibraryView(lib)
    with_len = SES.record(rows[0], view, lambda i: True, {"a": (300, None)}, meta["act_rate"])
    without = SES.record(rows[0], view, lambda i: True, {}, meta["act_rate"])
    assert with_len["duration"]["minutes"] == 12.0 and without["duration"]["minutes"] == 14.0
    assert "duration" in with_len["items"][0] and "duration" not in without["items"][0]


def test_instagram_time_is_scaled_from_likes_by_an_assumed_rate_and_says_so(tmp_path):
    lib = str(tmp_path / "lib")
    _lib(lib, [ig("r1"), ig("r2")], [{"item_id": "r1", "kind": "like", "at": at(0)},
                                     {"item_id": "r2", "kind": "like", "at": at(10)}])
    meta = SES.build(lib)
    # no seen list in this export: no rate of their own (`acts` counts those inside the seen list's period)
    assert meta["act_rate"] == {"value": 0.05, "basis": "assumed", "seen": 0, "acts": 0}
    rows, meta = SES.load(lib)
    from mvp.libview import LibraryView
    rec = SES.record(rows[0], LibraryView(lib), lambda i: True, {}, meta["act_rate"])
    # 2 likes at 1 in 20 -> 40 reels seen, 38 of them unlisted; 40 x 24 s = 16 minutes
    assert rec["duration"]["minutes"] == 16.0 and "1 in 20 liked" in rec["duration"]["basis"]
    assert [i["title"] for i in rec["items"]] == ["Reel r1", "Reel r2"]


def test_the_persons_own_rate_is_used_when_the_export_lists_what_they_saw(tmp_path):
    lib = str(tmp_path / "lib")
    items = [ig(f"v{k}") for k in range(200)]
    inter = [{"item_id": f"v{k}", "kind": "view", "at": at(k % 50, 1 + k // 50)} for k in range(200)]
    inter += [{"item_id": f"v{k}", "kind": "like", "at": at(k % 50, 1 + k // 50)} for k in range(0, 200, 10)]
    _lib(lib, items, inter)
    meta = SES.build(lib)
    assert meta["act_rate"]["basis"] == "own" and meta["act_rate"]["value"] == 0.1
    rows, meta = SES.load(lib)
    from mvp.libview import LibraryView
    rec = SES.record(rows[0], LibraryView(lib), lambda i: True, {}, meta["act_rate"])
    assert rec["duration"]["minutes"] == 20.0 and "assumed" not in rec["duration"]["basis"]   # 50 reels x 24 s


def test_private_items_and_friends_posts_count_in_the_time_but_are_never_listed(tmp_path):
    lib = str(tmp_path / "lib")
    _lib(lib, [ig("mine"), ig("secret"), ig("pal", rel="mutual")],
         [{"item_id": "mine", "kind": "view", "at": at(0)}, {"item_id": "secret", "kind": "view", "at": at(1)},
          {"item_id": "pal", "kind": "view", "at": at(2)}])
    SES.build(lib)
    stored = open(os.path.join(SES.folder(lib), "sessions.jsonl")).read()
    assert "pal" not in stored                                    # a friend's post: an event with no id
    rows, meta = SES.load(lib)
    from mvp.libview import LibraryView
    rec = SES.record(rows[0], LibraryView(lib), lambda i: i != "secret", {}, meta["act_rate"])
    assert [i["title"] for i in rec["items"]] == ["Reel mine"]
    assert rec["notListed"] == {"private": 1, "friends": 1} and rec["duration"]["minutes"] == 1.2


def test_the_command_prints_counts_only(tmp_path, capsys):
    lib = str(tmp_path / "lib")
    _lib(lib, [yt("a", dur=600)], [{"item_id": "a", "kind": "watch", "at": at(0)}])
    assert SES.main([lib]) == 0
    out = capsys.readouterr().out
    assert json.loads(out)["sessions"] == 1 and "Video" not in out


# ---------------------------------------------------------------- a session the app measured
def sess(ident="s_app1", **more):
    return dict({"id": ident, "startedAt": "2026-03-02T09:00:00Z",
                 "duration": {"minutes": 12, "estimated": False},
                 "items": [{"id": "i1", "url": "https://example.com/a", "title": "A", "progress": 0.5},
                           {"id": "i2", "url": "javascript:alert(1)", "title": "bad"}]}, **more)


def test_a_session_the_app_sends_is_kept_in_its_shape_and_an_estimated_one_is_never_written_over():
    got = SES.clean("s_app1", sess(extra="x"))
    assert [i["id"] for i in got["items"]] == ["i1"] and "extra" not in got
    assert got["duration"] == {"minutes": 12, "estimated": False}
    with pytest.raises(SES.Refused) as e:
        SES.clean("imp_abc", sess("imp_abc"))
    assert e.value.status == 409
    for bad in (None, sess("other"), sess(startedAt="soon"), sess(items="x")):
        with pytest.raises(SES.Refused):
            SES.clean("s_app1", bad)


# ---------------------------------------------------------------- over HTTP
def get(app, path):
    code, _h, body = req(app, "GET", path)
    return code, json.loads(body)


def test_history_serves_estimated_and_measured_sessions_newest_first_in_pages(app):
    bot = app["bot"]
    lib = bot.store.person(H)["library"]
    meta = SES.build(lib)
    assert meta["sessions"] >= 1 and str(lib).startswith("/tmp")
    code, _h, body = req(app, "PUT", "/app/history/sessions/s_app1", sess(startedAt="2031-01-01T09:00:00Z"))
    assert code == 200 and json.loads(body)["session"]["source"] == "app"
    code, page = get(app, "/app/history/sessions?limit=1")
    assert code == 200 and [s["id"] for s in page["sessions"]] == ["s_app1"] and page["next"] == "s_app1"
    code, page2 = get(app, "/app/history/sessions?limit=50&cursor=s_app1")
    assert code == 200 and page2["sessions"]
    seen, nxt = list(page2["sessions"]), page2["next"]
    while nxt:                                                    # every page, to the oldest
        code, more = get(app, f"/app/history/sessions?limit=50&cursor={nxt}")
        assert code == 200 and more["sessions"]
        seen += more["sessions"]
        nxt = more["next"]
    assert len(seen) == meta["sessions"] and len({s["id"] for s in seen}) == len(seen)
    page2 = {"sessions": seen}
    for s in page2["sessions"]:
        assert s["source"] == "imported" and s["id"].startswith("imp_")
        assert s["duration"]["estimated"] is True and s["duration"]["basis"]
        for i in s["items"]:
            assert i["url"].startswith("http") and i["title"]
    starts = [s["startedAt"] for s in page2["sessions"]]
    assert starts == sorted(starts, reverse=True)
    assert get(app, "/app/history/sessions?cursor=nope")[0] == 410
    assert get(app, f"/app/history/sessions/{page2['sessions'][0]['id']}/digest")[0] == 404
    imp = page2["sessions"][0]["id"]
    assert req(app, "PUT", f"/app/history/sessions/{imp}", sess(imp))[0] == 409
    assert req(app, "PUT", "/app/history/sessions/s_x", sess("s_y"))[0] == 400


def test_history_with_no_build_is_an_empty_page_not_an_error(app):
    import shutil
    shutil.rmtree(SES.folder(app["bot"].store.person(H)["library"]), ignore_errors=True)   # the library is shared
    assert get(app, "/app/history/sessions") == (200, {"sessions": [], "next": None})


def test_the_imports_address_takes_an_export_as_the_body_and_reports_the_job(app, tmp_path):
    from mvp.refresh import Refresher, inbox_dir
    bot = app["bot"]
    stages, ran = later()
    bot.refresher = Refresher(bot, prepare=fake_prepare(), background=False, settle_seconds=0, stages=stages)
    assert get(app, "/app/imports") == (200, {"imports": [], "waiting": 0})
    code, _h, body = req(app, "POST", "/app/imports?name=../my%20export.zip", raw=b"PK-not-a-real-zip",
                         ctype="application/zip")
    assert code == 202 and json.loads(body)["name"] == "my export.zip"
    assert os.listdir(inbox_dir(H)) == ["my export.zip"]
    assert req(app, "POST", "/app/imports", raw=b"", ctype="application/zip")[0] == 400
    assert req(app, "POST", "/app/imports", raw=b"x", ctype="application/zip", origin="http://evil.example")[0] == 403
    assert req(app, "POST", "/app/imports/resume")[0] == 409        # nothing finished to pick up


def test_the_two_sources_are_plugins_built_from_real_imports_and_refuse_what_they_cannot_do(app):
    bot = app["bot"]
    code, got = get(app, "/app/plugins")
    assert code == 200 and [p["id"] for p in got["plugins"]][:2] == ["youtube", "instagram"]
    for p in got["plugins"][:2]:
        assert p["kind"] == "social" and p["state"] == "installed" and p["included"] and p["verified"]
    code, cat = get(app, "/app/plugins/catalog")
    assert code == 200 and cat["sections"][0]["pluginIds"] == ["youtube", "instagram"]
    assert set(cat["featured"]) <= {c["id"] for c in cat["categories"]}
    code, d = get(app, "/app/plugins/youtube")
    d = d["detail"]
    assert code == 200 and d["authorization"] == "export" and d["actionGroups"] == []
    assert all(link["url"].startswith("https://") for link in d["links"])
    step = d["connection"]["steps"][0]
    assert step["action"]["kind"] == "import" and step["status"] in ("done", "pending")
    n = sum(1 for it in bot.view(bot.store.person(H)["library"]).items.values() if it.platform == "youtube")
    assert d["connection"]["status"] == ("connected" if n else "not_connected")
    # an import of it that failed, after one that worked: the page says so, with the fixed reason
    from mvp.refresh import _add_import
    _add_import(bot.store, {"handle": H, "at": "2026-03-01T10:00:00+00:00", "status": "done",
                            "sources": json.dumps({"instagram": 1, "youtube": 0, "refused": 0})})
    _add_import(bot.store, {"handle": H, "at": "2026-03-02T10:00:00+00:00", "status": "too_costly",
                            "sources": json.dumps({"instagram": 1, "youtube": 0, "refused": 0})})
    code, d = get(app, "/app/plugins/instagram")
    steps = d["detail"]["connection"]["steps"]
    assert steps[-1]["status"] == "warning" and "over the cost cap" in steps[-1]["text"]
    assert get(app, "/app/plugins")[1]["plugins"][1]["installedAt"] == "2026-03-01T10:00:00+00:00"
    assert req(app, "POST", "/app/plugins/youtube/install")[0] == 200
    assert req(app, "PATCH", "/app/plugins/youtube", {"enabled": True})[0] == 200
    for method, path, body in (("DELETE", "/app/plugins/youtube/install", None),
                               ("PATCH", "/app/plugins/youtube", {"enabled": False}),
                               ("POST", "/app/plugins/youtube/connect", None),
                               ("DELETE", "/app/plugins/youtube/connection", None),
                               ("PATCH", "/app/plugins/youtube/permissions", {"actions": {}})):
        code, _h, raw = req(app, method, path, body)
        assert code == 422 and len(json.loads(raw)["error"]) > 20, (method, path)
    assert get(app, "/app/plugins/tiktok")[0] == 404
    assert req(app, "POST", "/app/plugins/tiktok/connect")[0] == 404


def test_a_running_import_already_says_whose_file_it_is(fresh):
    """mvp90 (app-branch P-B2): `sources` is kept before anything is read, not when the import ends."""
    from mvp.refresh import Refresher
    seen, inner = [], fake_prepare()

    def prep(lib, cap):
        seen.append(IJ.view(fresh["bot"].store, H)[0])
        return inner(lib, cap)
    fresh["bot"].refresher = Refresher(fresh["bot"], prepare=prep, background=False, settle_seconds=0, stages={})
    drop(fresh, fresh["ig_zip"])
    assert fresh["bot"].refresher.poll() == 1
    assert seen and seen[0]["status"] == "running" and seen[0]["sources"] == ["instagram"]
    assert IJ.view(fresh["bot"].store, H)[0]["sources"] == ["instagram"]
