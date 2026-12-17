"""mvp82 (app-branch C-B2, C-B10 to C-B12, H-B6; A-043's third answer): the app's settings and its usage view.
A made-up library; no model is asked."""
import json
import os
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import app, call  # noqa: E402,F401
from mvp.tests.test_brain_r78_live import live, put  # noqa: E402,F401
from mvp.tests.test_brain_r80_tracker import TR, ask, stats, tr  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402


def get(d):
    code, _h, raw = call(d, "/app/settings")
    return code, json.loads(raw)


def patch(d, **body):
    code, _h, raw = call(d, "/app/settings", body, method="PATCH")
    return code, json.loads(raw)


@pytest.fixture()
def clean(app):
    store = app["bot"].store
    for key in ("appsettings", "brainweb", "privacy"):
        store.x("DELETE FROM state WHERE key=?", (f"{key}:{H}",))
    return app


def test_the_settings_start_at_their_defaults_and_name_what_the_pickers_may_offer(clean):
    code, s = get(clean)
    assert code == 200 and s["web"]["consent"] is False and s["linksOnly"] is False and s["taste"]["on"] is True
    assert s["history"] == {"listPrivate": False, "removeWithScroll": False}
    assert s["privacy"]["topics"] == [] and "health" in s["privacy"]["allTopics"]
    assert set(s["models"]["models"]) == {"haiku-5.5", "sonnet-5.5", "opus-5.5"} and "low" in s["models"]["efforts"]
    status = json.loads(call(clean, "/app/status")[2])
    assert status["pickers"] == s["models"] and {"settings", "usage"} <= set(status["serves"])


def test_the_web_consent_is_read_and_set_and_is_the_one_a_typed_yes_sets(clean):
    from mvp.brain import outsideweb as OW
    from mvp.brain import websearch as WS
    store = clean["bot"].store
    code, s = patch(clean, web={"consent": True})
    assert code == 200 and s["web"]["consent"] is True
    assert OW.allowed(store, H) and WS.allowed(store, H)
    code, s = patch(clean, web={"consent": False})
    assert s["web"]["consent"] is False and not OW.allowed(store, H) and not WS.allowed(store, H)


def test_the_privacy_level_the_taste_switch_and_links_only_are_kept(clean):
    from mvp import brainwire as BW
    bot = clean["bot"]
    code, s = patch(clean, privacy={"topics": ["money", "health"], "names": ["  Some   Channel "]},
                    taste={"on": False}, linksOnly=True)
    assert code == 200 and s["privacy"]["topics"] == ["health", "money"] and s["privacy"]["names"] == ["Some Channel"]
    assert BW.privacy_of(bot, H)["topics"] == ["health", "money"]
    assert s["taste"]["on"] is False and not BW.taste_on(bot, H) and not BW.taste_may_ask(bot, H)
    assert s["linksOnly"] is True and get(clean)[1] == s
    assert patch(clean, taste={"on": True})[1]["taste"]["on"] is True and BW.taste_on(bot, H)
    assert get(clean)[1]["linksOnly"] is True                         # only what is named changes


def test_a_bad_change_is_refused_whole_and_nothing_is_written(clean):
    before = get(clean)[1]
    for body in ({"linksOnly": "yes"}, {"web": {"consent": 1}}, {"privacy": {"topics": ["chess"], "names": []}},
                 {"history": {"listFriends": True}}, {"colour": "blue"}, {"taste": {}},
                 {"linksOnly": True, "history": {"listPrivate": "on"}}):
        code, got = patch(clean, **body)
        assert code == 400 and got["error"], body
    assert get(clean)[1] == before


def test_clearing_the_taste_record_removes_its_lines(clean):
    from mvp.brain import taste as TS
    bot = clean["bot"]
    TS.add(bot.store, H, bot.clock(), "up", "card", "links", "k1", title="A made-up title")
    assert TS.counts(TS.load(bot.store, H))
    patch(clean, taste={"clear": True})
    st = TS.load(bot.store, H)
    assert not st.get("events") and not st.get("toward") and not st.get("away")


def test_their_setting_lists_private_items_in_a_session_and_on_a_tracker_day_marked(tr, monkeypatch):
    clean_state = tr["bot"].store
    clean_state.x("DELETE FROM state WHERE key=?", (f"appsettings:{H}",))
    s = stats(tr)
    busiest = s["headline"]["busiest_day"]
    _code, d = ask(tr, "history_day", date=busiest["date"], range="all", filters={})
    hidden, title = d["items"][0]["id"].split("@")[0], d["items"][0]["title"]
    from mvp.brain import names as N
    real = N.Lib.is_visible
    monkeypatch.setattr(N.Lib, "is_visible", lambda self, i: i != hidden and real(self, i))
    _code, d1 = ask(tr, "history_day", date=busiest["date"], range="all", filters={})
    page = json.loads(call(tr, "/app/history/sessions?limit=50")[2])["sessions"]
    assert d1["private"] >= 1 and title not in json.dumps(d1) and title not in json.dumps(page)
    assert patch(tr, history={"listPrivate": True})[0] == 200
    _code, d2 = ask(tr, "history_day", date=busiest["date"], range="all", filters={})
    mine = [i for i in d2["items"] if i.get("private")]
    assert mine and mine[0]["title"] == title and "topic" not in mine[0] and "channel" not in mine[0]
    assert d2["private"] == d1["private"]                               # still counted as private
    rows, _meta = tr["SES"].load(tr["person"]["library"])
    sid = next(r["id"] for r in rows if any(e[0] == hidden for e in r["events"]))
    rec = tr["SES"].one(tr["bot"], tr["person"], sid, tr["bot"].channel.kept)
    listed = [i for i in rec["items"] if i.get("private")]
    assert listed and listed[0]["title"] == title and not (rec.get("notListed") or {}).get("private")
    patch(tr, history={"listPrivate": False})
    rec = tr["SES"].one(tr["bot"], tr["person"], sid, tr["bot"].channel.kept)
    assert title not in json.dumps(rec) and rec["notListed"]["private"] == 1
    assert title not in json.dumps(stats(tr))                           # the bars and records never name it
    patch(tr, history={"listPrivate": False})


def test_removing_a_scroll_session_keeps_its_history_session_unless_their_setting_says_otherwise(live):
    store = live["bot"].store
    store.x("DELETE FROM state WHERE key=?", (f"appsettings:{H}",))
    ch = live["bot"].channel
    from mvp import brainwire as BW
    for sid in ("sa", "sb"):
        put(live, {"id": sid, "startedAt": "2030-03-02T09:00:00Z",
                   "items": [{"id": "i0", "url": "https://example.com/a", "title": "T"}]})
    ch._chats_gone(BW, H, ["sa"])
    assert store.app_session(H, "sa") is not None                       # separate by default
    assert patch(live, history={"removeWithScroll": True})[0] == 200
    ch._chats_gone(BW, H, ["sb"])
    assert store.app_session(H, "sb") is None and store.app_session(H, "sa") is not None
    patch(live, history={"removeWithScroll": False})


def test_usage_says_today_the_cap_and_each_day_in_figures_only(clean, monkeypatch):
    from mvp import config
    code, _h, raw = call(clean, "/app/usage")
    u = json.loads(raw)
    assert code == 200 and u["today"]["capUsd"] == config.daily_cap() and len(u["days"]) == 30
    assert u["days"][-1]["day"] <= u["days"][-1]["day"] and all(set(d) == {"day", "usd"} for d in u["days"])
    assert u["today"]["leftUsd"] == round(max(0.0, u["today"]["capUsd"] - u["today"]["usd"]), 4)
    monkeypatch.delenv("MVP_DAILY_CAP_USD", raising=False)
    monkeypatch.setenv("MVP_SMART", "1")
    assert config.daily_cap() == 20.0                                   # the founders' figure while testing


def test_links_only_is_what_a_chat_turn_of_the_app_runs_in_while_their_setting_is_on(clean):
    seen = []
    ch = clean["bot"].channel
    real = ch.app_turn

    def spy(person, prompt, chat, links=None, **kw):
        seen.append(links)
        return real(person, prompt, chat, links=links, **kw)
    ch.app_turn = spy
    try:
        call(clean, "/app/chat", {"prompt": "what did I save about bread?"})
        patch(clean, linksOnly=True)
        call(clean, "/app/chat", {"prompt": "what did I save about bread?"})
    finally:
        del ch.app_turn
        patch(clean, linksOnly=False)
    assert seen == [False, True]
