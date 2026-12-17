"""mvp70 (A-036): a rule made on the app's Rules page; an id that stays; Manual unless the app says auto."""
import json
import os
import sys

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from mvp.appstore import rules_port as RP  # noqa: E402
from mvp.appstore.service import Refused  # noqa: E402
from mvp.tests.test_mvp import compose_picks, env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import ORIGIN, app, call, events  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import req  # noqa: E402
from mvp.tests.test_brain_r69_rules import ONCE, rules, turn  # noqa: E402
from mvp.tests.test_slice2 import H, note_spec, pasta_spec  # noqa: E402

TZ = "Europe/London"


# ---------------------------------------------------------------- the page's trigger, as the engine's `when`
def test_each_trigger_the_editor_makes_becomes_a_when_the_engine_runs():
    assert RP.when_of({"type": "once", "at": "2027-01-05T15:00:00Z"}, TZ) == \
        {"type": "once", "date": "2027-01-05", "times": ["15:00"]}
    assert RP.when_of({"type": "once", "at": "2027-07-05T15:00:00Z"}, TZ)["times"] == ["16:00"]   # their own clock
    assert RP.when_of({"type": "schedule", "cron": "0 9 * * *", "timezone": TZ}, TZ) == \
        {"type": "schedule", "times": ["09:00"]}
    assert RP.when_of({"type": "schedule", "cron": "30 8,20 * * 1,4"}, TZ) == \
        {"type": "schedule", "times": ["08:30", "20:30"], "days": ["MON", "THU"]}
    assert RP.when_of({"type": "schedule", "cron": "0 18 * * 1-5"}, TZ)["days"] == ["MON", "TUE", "WED", "THU", "FRI"]
    assert RP.when_of({"type": "schedule", "cron": "0 18 * * 0"}, TZ)["days"] == ["SUN"]
    assert RP.when_of({"type": "schedule", "cron": "15 7 1 * *"}, TZ) == \
        {"type": "schedule", "times": ["07:15"], "month_days": [1]}
    assert RP.when_of({"type": "schedule", "cron": "0 9 * * *", "timezone": "America/New_York"}, TZ)["tz"] == \
        "America/New_York"
    assert RP.when_of({"type": "random", "perWeek": 3}, TZ) == {"type": "random", "per": "week", "count": 3}
    assert RP.when_of({"type": "input_event", "event": "item.saved"}, TZ) == {"type": "new_items"}


def test_a_when_made_from_a_trigger_reads_back_as_the_same_trigger():
    for t in ({"type": "schedule", "cron": "0 9 * * *", "timezone": TZ},
              {"type": "schedule", "cron": "30 8,20 * * 1,4", "timezone": TZ},
              {"type": "schedule", "cron": "15 7 1 * *", "timezone": TZ},
              {"type": "random", "perWeek": 3}, {"type": "input_event", "event": "item.saved"},
              {"type": "once", "at": "2027-01-05T15:00:00Z"}):
        assert RP.trigger_of(RP.when_of(t, TZ), TZ) == (t, True)


@pytest.mark.parametrize("bad", [
    None, {}, {"type": "deadline", "at": "2027-01-05T15:00:00Z"}, {"type": "input_event", "event": "email.received"},
    {"type": "once", "at": "soon"}, {"type": "once", "at": "2027-01-05T15:00:00"},
    {"type": "schedule", "cron": "*/5 * * * *"}, {"type": "schedule", "cron": "0 9 1 * 1"},
    {"type": "schedule", "cron": "0 9 * 6 *"}, {"type": "schedule", "cron": "0 25 * * *"},
    {"type": "schedule", "cron": "0 9 * * 9"}, {"type": "schedule", "cron": "0 9 * * *; rm"},
    {"type": "schedule", "cron": "0 9 * * *", "timezone": "Mars/Phobos"},
    {"type": "random", "perWeek": 0}, {"type": "random", "perWeek": "many"}])
def test_a_trigger_the_engine_cannot_run_is_refused_not_made_to_fit(bad):
    with pytest.raises(Refused) as e:
        RP.when_of(bad, TZ)
    assert e.value.status == 422


# ---------------------------------------------------------------- POST /app/rules
def new(ident="rule_a1", text="send me quick pasta ideas", when=None, **more):
    return dict({"id": ident, "kind": "rule", "title": "", "text": text,
                 "when": when or {"type": "schedule", "cron": "0 9 * * 1", "timezone": TZ},
                 "permission": "manual", "projectId": None}, **more)


def reads(app, answer):
    seen = []

    def read(u):
        seen.append(u)
        return answer
    app["e"]["state"]["answers"]["mvp_interpret"] = read
    app["e"]["state"]["answers"]["mvp_compose"] = compose_picks({"n": 1, "title": "Pasta A", "why": "Good.",
                                                                 "verdict": "clear"})
    return seen


START = {"status": "active", "previewSeen": True}
PASTA = {"intent": "new_rule", "spec": pasta_spec({"type": "schedule", "times": ["07:00"]})}
NOTE = {"intent": "new_rule", "spec": note_spec({"type": "schedule", "times": ["07:00"]}, "water the cactus")}


def test_a_rule_made_on_the_page_waits_with_its_preview_and_the_editors_time_not_the_models(app):
    reads(app, PASTA)
    sent = len(app["ch"].outbox) if hasattr(app["ch"], "outbox") else None
    code, _h, body = req(app, "POST", "/app/rules", new(title="  Pasta  Mondays "))
    assert code == 200, body
    r = json.loads(body)["rule"]
    assert code == 200 and r["id"] == "rule_a1" and r["status"] == "draft" and r["source"] == "self"
    assert r["title"] == "Pasta Mondays" and r["text"] == "send me quick pasta ideas"
    assert r["when"] == {"type": "schedule", "cron": "0 9 * * 1", "timezone": r["when"]["timezone"]}   # not 07:00
    assert r["preview"]["text"]                                     # what it would send: shown before Start
    assert app["bot"].store.rules(H) == []                          # nothing runs yet
    p = app["bot"].store.pending(H)
    assert p["kind"] == "confirm_rule" and p["payload"]["page"] is True and p["payload"]["run_id"]
    if sent is not None:
        assert len(app["ch"].outbox) == sent                 # nothing was said in any chat
    assert [x["id"] for x in rules(app)] == ["rule_a1"]


def test_starting_it_keeps_its_id_and_the_same_post_again_makes_nothing_and_pays_nothing(app):
    seen = reads(app, PASTA)
    req(app, "POST", "/app/rules", new())
    again = json.loads(req(app, "POST", "/app/rules", new())[2])["rule"]       # a retry, while it waits
    assert again["id"] == "rule_a1" and again["status"] == "draft" and len(seen) == 1
    code, _h, body = req(app, "PATCH", "/app/rules/rule_a1", START)
    r = json.loads(body)["rule"]
    assert code == 200 and r["id"] == "rule_a1" and r["status"] == "active" and r["source"] == "self"
    assert "preview" not in r and r["nextRunAt"]
    (row,) = app["bot"].store.rules(H)
    assert row["spec"]["when"]["times"] == ["09:00"] and row["spec"]["when"]["days"] == ["MON"]
    again = json.loads(req(app, "POST", "/app/rules", new())[2])["rule"]       # a retry, after it started
    assert again["id"] == "rule_a1" and again["status"] == "active" and len(seen) == 1
    assert len(app["bot"].store.rules(H)) == 1
    r = json.loads(req(app, "PATCH", "/app/rules/rule_a1", {"status": "paused"})[2])["rule"]
    assert r["id"] == "rule_a1" and r["status"] == "paused"
    assert req(app, "GET", "/app/rules/rule_a1/runs")[0] == 200


def test_a_reminder_made_on_the_page_is_held_with_a_line_that_asks_for_no_reply(app):
    reads(app, NOTE)
    r = json.loads(req(app, "POST", "/app/rules", new("rule_b2", "remind me to water the cactus"))[2])["rule"]
    assert r["status"] == "draft" and "water the cactus" in r["preview"]["text"]
    assert "Reply YES" not in r["preview"]["text"] and app["bot"].store.pending(H)["payload"]["run_id"] is None
    assert json.loads(req(app, "PATCH", "/app/rules/rule_b2", START)[2])["rule"]["id"] == "rule_b2"


def test_what_does_not_read_as_a_rule_is_refused_and_nothing_is_written(app):
    for answer in ({"intent": "chat", "reply": "Hello!"}, {"intent": "stop_all"}, {"intent": "library_stats"},
                   {"intent": "set_profile", "profile": {"diet": ["vegan"]}}):
        reads(app, answer)
        code, _h, body = req(app, "POST", "/app/rules", new("rule_c3", "stop everything and say hi"))
        assert code == 422 and json.loads(body)["error"], answer
    reads(app, PASTA)
    assert req(app, "POST", "/app/rules", new("rule_c3", when={"type": "deadline", "at": "2027-01-01T00:00:00Z"}))[0] == 422
    for bad in (new("r5"), new("draft"), new("bad id!"), new("rule_c3", text=""), new("rule_c3", text="x" * 2001),
                new("rule_c3", projectId="p_none"), new("rule_c3", title="t" * 121)):
        assert req(app, "POST", "/app/rules", bad)[0] == 400, bad
    assert rules(app) == [] and app["bot"].store.pending(H) is None and app["bot"].store.rules(H) == []
    assert not app["bot"].store.person(H).get("paused")            # (nothing the text said was done)


def test_a_model_that_fails_is_a_plain_error_and_nothing_is_written(app):
    def boom(u):
        raise TimeoutError("slow")
    app["e"]["state"]["answers"]["mvp_interpret"] = boom
    code, _h, body = req(app, "POST", "/app/rules", new("rule_d4"))
    assert code == 502 and b"TimeoutError" not in body and rules(app) == []


def test_a_draft_from_the_page_replaces_one_waiting_in_a_chat_and_only_one_waits(app):
    app["e"]["state"]["answers"]["mvp_interpret"] = lambda u: ONCE
    turn(app, "remind me in 2 hrs to take the laundry out", "manual")
    (first,) = rules(app)
    reads(app, PASTA)
    req(app, "POST", "/app/rules", new("rule_e5"))
    (d,) = rules(app)
    assert d["id"] == "rule_e5" and "chatId" not in d
    assert req(app, "PATCH", f"/app/rules/{first['id']}", {"status": "active"})[0] == 404


def test_another_person_cannot_reach_a_rule_by_the_id_the_page_gave_it(app):
    reads(app, PASTA)
    req(app, "POST", "/app/rules", new("rule_f6"))
    assert req(app, "PATCH", "/app/rules/rule_f6", START)[0] == 200
    other = RP.Rules(app["bot"], app["bot"].channel.kept)
    assert other._key("+15550009999", "rule_f6") is None
    with pytest.raises(Refused):
        other._row("+15550009999", "rule_f6")


def test_a_page_rule_never_starts_on_a_preview_nobody_saw(app):
    reads(app, PASTA)
    req(app, "POST", "/app/rules", new("rule_g7"))
    code, _h, body = req(app, "PATCH", "/app/rules/rule_g7", {"status": "active"})     # today's app: no mark
    assert code == 409 and "preview" in json.loads(body)["error"] and app["bot"].store.rules(H) == []
    assert rules(app)[0]["preview"]["seen"] is False
    out = turn(app, "yes", "manual")                               # a YES in a chat: the preview first
    said = "".join(e.get("text", "") for e in out if e["type"] == "text")
    assert "Rules page" in said and "Reply YES to start it" in said and app["bot"].store.rules(H) == []
    (d,) = rules(app)
    assert d["id"] == "rule_g7" and d["status"] == "draft" and d["preview"]["seen"] is True
    turn(app, "yes", "manual")                                     # now it was shown: this YES starts it
    (r,) = rules(app)
    assert r["id"] == "rule_g7" and r["status"] == "active" and len(app["bot"].store.rules(H)) == 1


def test_a_rule_that_names_one_of_their_apps_or_someone_elses_email_is_not_held_from_the_page(app):
    reads(app, PASTA)
    for text in ("add quick pasta ideas to my ticktick list", "email quick pasta ideas to sam@example.com"):
        code, _h, body = req(app, "POST", "/app/rules", new("rule_h8", text))
        assert code == 422 and "in a chat" in json.loads(body)["error"], text
        assert app["bot"].store.pending(H) is None
    assert app["bot"].store.rules(H) == []


def test_a_question_open_in_a_chat_is_not_dropped_by_a_rule_from_the_page(app):
    seen = reads(app, PASTA)
    app["bot"].store.set_pending(H, "clarify", {"text": "send me things"}, at=app["bot"].clock())
    code, _h, body = req(app, "POST", "/app/rules", new("rule_i9"))
    assert code == 409 and seen == [] and app["bot"].store.pending(H)["kind"] == "clarify"


# ---------------------------------------------------------------- Manual unless the app says auto
@pytest.mark.parametrize("permission", [None, "ask", "Manual", 1])
def test_a_turn_that_does_not_say_auto_is_manual(app, permission):
    app["e"]["state"]["answers"]["mvp_interpret"] = lambda u: ONCE
    out = turn(app, "remind me in 2 hrs to take the laundry out", permission)
    assert "Reply YES to start it" in "".join(e.get("text", "") for e in out if e["type"] == "text")
    assert app["bot"].store.rules(H) == []
