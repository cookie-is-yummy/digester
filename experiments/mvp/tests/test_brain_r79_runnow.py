"""mvp79 (plan B8; A-044): "Run now" on the Rules page runs the rule as "run 1" does in a chat. Fakes only."""
import json
import os
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import app, call  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import req  # noqa: E402
from mvp.tests.test_brain_r69_rules import ONCE, REMIND, rules, say, turn  # noqa: E402
from mvp.tests.test_brain_r75_events import Listen  # noqa: E402
from mvp.tests.test_slice2 import H, pasta_spec  # noqa: E402


def run(app, ident="r1", key="k1"):
    code, _h, body = req(app, "POST", f"/app/rules/{ident}/run", {"key": key})
    return code, json.loads(body)


def out(app):
    return [m["text"] for m in app["ch"].threads.get(H, []) if m["dir"] == "out"]


def test_run_now_sends_the_rules_answer_once_and_leaves_its_times_alone(app):
    say(app, "every monday at 9 remind me to water the cactus", REMIND)
    bot = app["bot"]
    nxt, n = bot.store.rule(1)["next_run_at"], len(out(app))
    code, got = run(app)
    assert code == 200 and got["run"]["status"] == "succeeded" and got["run"]["ruleId"] == "r1", got
    assert len(out(app)) == n + 1 and "water the cactus" in out(app)[-1].lower()
    assert bot.store.rule(1)["next_run_at"] == nxt and bot.store.rule(1)["status"] == "active"
    assert run(app)[1] == got and len(out(app)) == n + 1               # the same key: the same run, nothing sent
    code, again = run(app, key="k2")
    assert code == 200 and again["run"]["id"] != got["run"]["id"] and len(out(app)) == n + 2
    page = json.loads(req(app, "GET", "/app/rules/r1/runs")[2])["runs"]
    assert [r["id"] for r in page] == [again["run"]["id"], got["run"]["id"]]
    assert rules(app)[0]["unseen"] == 2


def test_a_paused_rule_runs_and_stays_paused_and_one_that_cannot_run_says_why(app):
    say(app, "every monday at 9 remind me to water the cactus", REMIND)
    bot = app["bot"]
    assert req(app, "PATCH", "/app/rules/r1", {"status": "paused"})[0] == 200
    assert run(app)[0] == 200 and bot.store.rule(1)["status"] == "paused"
    bot.store.update_rule(1, status="done")
    n = len(out(app))
    code, got = run(app, key="k3")
    assert code == 409 and got["error"] and len(out(app)) == n
    assert run(app, "r9")[0] == 404
    assert req(app, "POST", "/app/rules/r1/run")[0] == 415              # the app sends its key as JSON


def test_a_rule_waiting_for_its_yes_is_not_run(app):
    app["e"]["state"]["answers"]["mvp_interpret"] = lambda u: ONCE
    turn(app, "remind me in 2 hrs to take the laundry out", "manual")
    (r,) = rules(app)
    assert r["status"] == "draft"
    code, got = run(app, r["id"])
    assert code == 409 and "YES" in got["error"]


def test_over_the_cap_nothing_runs_and_the_page_is_told_in_words(app, monkeypatch):
    from mvp.schema import RuleSpec
    say(app, "every monday at 9 remind me to water the cactus", REMIND)
    bot = app["bot"]
    spec = RuleSpec.model_validate(pasta_spec({"type": "schedule", "times": ["09:00"], "days": ["MON"]}))
    bot.store.update_rule(1, spec=spec.stored())
    monkeypatch.setattr(bot, "_over_cap", lambda person: "daily")
    n, runs = len(out(app)), bot.store.q("SELECT COUNT(*) AS n FROM runs")[0]["n"]
    code, got = run(app)
    assert code == 429 and "tomorrow" in got["error"]
    assert len(out(app)) == n and bot.store.q("SELECT COUNT(*) AS n FROM runs")[0]["n"] == runs


def test_a_run_that_fails_sends_nothing_and_a_send_that_fails_is_said(app, monkeypatch):
    say(app, "every monday at 9 remind me to water the cactus", REMIND)
    bot = app["bot"]
    n = len(out(app))

    def broken(person, spec, kind, rule_id=None, **_kw):
        rid = bot.store.add_run(handle=H, rule_id=rule_id, kind=kind, status="error", error="Boom",
                                at=bot.clock().isoformat())
        return "", rid, 0
    real = bot.run
    monkeypatch.setattr(bot, "run", broken)
    code, got = run(app)
    assert code == 200 and got["run"]["status"] == "failed" and got["run"]["error"] and len(out(app)) == n
    monkeypatch.setattr(bot, "run", real)

    def no_send(*a, **k):
        raise RuntimeError("x")
    monkeypatch.setattr(bot, "deliver", no_send)
    code, got = run(app, key="k2")
    assert code == 200 and got["run"]["status"] == "failed" and "could not be sent" in got["run"]["error"]
    assert len(out(app)) == n


def test_the_rules_stream_tells_the_run(app):
    say(app, "every monday at 9 remind me to water the cactus", REMIND)
    s = Listen(app, "/app/rules/events")
    try:
        time.sleep(0.2)
        before = len(s.got)
        assert run(app)[0] == 200
        got = s.wait(before + 1)
        assert got[-1]["type"] == "rule" and got[-1]["rule"]["unseen"] == 1 and got[-1]["rule"]["lastRunAt"]
    finally:
        s.close()
