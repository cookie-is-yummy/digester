"""mvp79 (plan B8; A-044): "Run now" on the Rules page runs the rule as "run 1" does in a chat. Fakes only."""
import json
import os
import sys
import time
import urllib.error
import urllib.request

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import ORIGIN, app, call  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import req  # noqa: E402
from mvp.tests.test_brain_r69_rules import ONCE, REMIND, rules, say, turn  # noqa: E402
from mvp.tests.test_brain_r75_events import Listen  # noqa: E402
from mvp.tests.test_mvp import compose_picks  # noqa: E402
from mvp.tests.test_slice2 import H, pasta_spec  # noqa: E402


def run(app, ident="r1", key="key_mh2k9x1ab3f"):
    """As the app sends it (app/src/rules/stores.ts): no body, the key as a header."""
    r = urllib.request.Request(app["base"] + f"/app/rules/{ident}/run", method="POST")
    r.add_header("Origin", ORIGIN)
    r.add_header("Accept", "application/json")
    if key:
        r.add_header("Idempotency-Key", key)
    try:
        with urllib.request.urlopen(r, timeout=60) as res:
            return res.status, json.loads(res.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode())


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
    assert run(app, key=None)[0] == 409                                 # no key: still answered in words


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


def test_a_rule_that_searches_and_acts_does_each_once_for_one_press(app):
    bot = app["bot"]
    app["e"]["state"]["answers"]["mvp_compose"] = compose_picks({"n": 1, "title": "P", "why": "Good.",
                                                                "verdict": "clear"})
    say(app, "pasta every friday at 7pm, and put it on my list", {"intent": "new_rule", "spec": dict(
        pasta_spec(), do=[{"action": "todo.add"}, {"action": "message.send"}])})
    say(app, "yes", {"intent": "confirm"})
    (r,) = bot.store.rules(H)
    assert r["status"] == "active" and [a["action"] for a in r["spec"]["do"]] == ["todo.add", "message.send"]
    nxt, n = r["next_run_at"], len(out(app))
    acts = lambda: [a["action"] for a in bot.store.q("SELECT action FROM action_log WHERE rule_id=? AND status='done' "  # noqa: E731
                                                     "ORDER BY id", (r["id"],))]
    before = acts()
    code, got = run(app)
    assert code == 200 and got["run"]["status"] == "succeeded" and got["run"]["summary"] == "Sent 1 pick", got
    m = len(out(app))                                                    # the answer and its link
    assert acts() == before + ["todo.add", "message.send"] and m > n
    assert run(app)[1] == got and acts() == before + ["todo.add", "message.send"] and len(out(app)) == m
    assert bot.store.rule(r["id"])["next_run_at"] == nxt


def test_the_rules_stream_tells_the_run(app):
    say(app, "every monday at 9 remind me to water the cactus", REMIND)
    s = Listen(app, "/app/rules/events")
    try:
        time.sleep(0.2)
        before = len(s.got)
        assert run(app)[0] == 200
        s.wait(before + 1)
        end = time.monotonic() + 5      # (mvp84: the rule's own chat is made first, which is an event of its own;
        got = []                        #  mvp87: the run is told as an event of its own too)
        while not (got and got[-1]["rule"].get("unseen") == 1) and time.monotonic() < end:
            time.sleep(0.05)
            got = [e for e in list(s.got) if e["type"] == "rule"]
        assert got[-1]["rule"]["unseen"] == 1 and got[-1]["rule"]["lastRunAt"]
    finally:
        s.close()
