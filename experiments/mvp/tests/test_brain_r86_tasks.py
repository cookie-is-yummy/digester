"""mvp86 (A-045 stage 1; app-branch R-B5): a scheduled task is a kept prompt and a time. Its run goes through the
chat core with the read tools alone; the answer is kept as a turn of the task's own chat; nothing else changes."""
import json
import os
import sys
import time
from datetime import datetime, timedelta, timezone

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from mvp.tests.test_mvp import compose_picks, env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import LEAD, SAVES_Q, app, call, chat, events, ga, script, tu  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import req  # noqa: E402
from mvp.tests.test_brain_r79_runnow import run as run_now  # noqa: E402
from mvp.tests.test_slice2 import H  # noqa: E402

SAID = "You saved Watercolor portrait lesson 1 on 3 October 2026"      # LEAD, as it is shown
AT = "2026-11-22T18:00:00Z"          # an hour after the test clock (test_brain_tools.NOW)


def task(ident="task_a1", text=SAVES_Q, when=None, **more):
    return dict({"id": ident, "kind": "task", "title": "Watercolor check", "text": text,
                 "when": when or {"type": "once", "at": AT}, "permission": "manual", "projectId": None}, **more)


@pytest.fixture()
def tasks(app, monkeypatch):
    monkeypatch.setenv("MVP_TASKS", "1")
    return app


def js(got):
    return json.loads(got[2])


def rules(app):
    return {r["id"]: r for r in js(req(app, "GET", "/app/rules"))["rules"]}


def wait_run(app, ident="task_a1", n=1, seconds=20):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        runs = js(req(app, "GET", f"/app/rules/{ident}/runs"))["runs"]
        if len(runs) >= n and all(r["status"] != "running" for r in runs):
            return runs
        time.sleep(0.05)
    raise AssertionError("the task did not run")


def test_with_the_switch_off_a_task_is_refused_as_before_and_nothing_ticks(app):
    code, _h, raw = req(app, "POST", "/app/rules", task())
    assert code == 422 and "not built" in json.loads(raw)["error"]
    assert app["ch"].tasks_tick(app["bot"].clock()) == 0
    assert "task_a1" not in rules(app)


def test_a_task_is_kept_runs_at_its_time_once_and_its_answer_is_a_turn_of_its_own_chat(tasks):
    app = tasks
    code, _h, ev = chat(app)                                   # a chat of theirs, with its own state
    cid = ev[0]["chatId"]
    from mvp import brainwire as BW
    doc = json.dumps(app["ch"].kept.context.snapshot(H), sort_keys=True)
    code, _h, raw = req(app, "POST", "/app/rules", task())
    assert code == 200, raw
    rec = json.loads(raw)["rule"]
    assert rec["kind"] == "task" and rec["status"] == "active" and rec["nextRunAt"].startswith("2026-11-22T18:00")
    assert rec["access"] == {"history": True, "outside": False, "shared": False}
    assert js(req(app, "POST", "/app/rules", task()))["rule"]["id"] == "task_a1"     # the same id again: the same
    assert js(req(app, "GET", "/app/rules/task_a1/runs"))["runs"] == []
    script(app, [[tu("search", {"query": "watercolor ideas"})], [ga(LEAD)]])
    prov = app["bot"].brain_provider
    time.sleep(0.3)
    assert not prov.sent                                        # not before its time
    app["e"]["clock"][0] = datetime(2026, 11, 22, 18, 0, 30, tzinfo=timezone.utc)
    run = wait_run(app)[0]
    assert run["status"] == "succeeded" and run["ruleId"] == "task_a1" and run["seen"] is False
    # the read tools alone: nothing that keeps or changes a word of theirs was offered
    names = {t["name"] for t in prov.sent[0][1]}
    assert "search" in names and not names & {"edit_context", "update_context", "remember", "outside_search",
                                              "web_search", "propose_rule", "propose_send"}
    rec = rules(app)["task_a1"]
    assert rec["status"] == "completed" and rec["unseen"] == 1 and "nextRunAt" not in rec
    turns = js(req(app, "GET", f"/app/workspace/chats/{run["chatId"]}/turns"))["turns"]
    assert [t["id"] for t in turns] == [run["turnId"]] and turns[0]["prompt"] == "" and turns[0]["ruleId"] == "task_a1"
    assert SAID in json.dumps(turns[0]["blocks"], ensure_ascii=False)
    snap = js(req(app, "GET", "/app/workspace"))
    assert "rule" in next(c for c in snap["chats"] if c["id"] == run["chatId"]).get("flags", [])
    # it ran once: a later tick starts nothing
    n = len(prov.sent)
    app["e"]["clock"][0] += timedelta(hours=3)
    time.sleep(0.3)
    assert len(prov.sent) == n and len(js(req(app, "GET", "/app/rules/task_a1/runs"))["runs"]) == 1
    # nothing of theirs moved: no card waits, their document is as it was, their own chat still answers
    assert app["bot"].store.pending(H) is None
    assert json.dumps(app["ch"].kept.context.snapshot(H), sort_keys=True) == doc
    assert [t for t in js(req(app, "GET", f"/app/workspace/chats/{cid}/turns"))["turns"]]
    assert len([m for m in app["ch"].threads.get(H, []) if SAID in str(m.get("text"))
                and m.get("dir") == "out"]) == 1            # the chat's own answer only: the task's is not here
    code, _h, ev = chat(app, chat_id=cid)
    assert ev[-1]["type"] == "done" and any(e["type"] == "text" for e in ev)
    assert not BW.task_scoped(app["bot"], H)
    # opened: no longer new
    assert req(app, "POST", f"/app/rules/task_a1/runs/{run['id']}/seen", {})[0] == 200
    assert rules(app)["task_a1"]["unseen"] == 0


def test_a_run_they_ask_for_runs_now_and_the_same_key_never_runs_twice(tasks):
    app = tasks
    assert req(app, "POST", "/app/rules", task(when={"type": "schedule", "cron": "0 9 * * 1"}))[0] == 200
    nxt = rules(app)["task_a1"]["nextRunAt"]
    script(app, [[tu("search", {"query": "watercolor ideas"})], [ga(LEAD)]])
    prov = app["bot"].brain_provider
    code, got = run_now(app, "task_a1", "key_mh2k9x1ab3f")
    assert code == 200, got
    run = got["run"]
    assert run["status"] == "succeeded" and run["turnId"]
    n = len(prov.sent)
    assert run_now(app, "task_a1", "key_mh2k9x1ab3f") == (200, got) and len(prov.sent) == n   # the same key: no run
    assert len(js(req(app, "GET", "/app/rules/task_a1/runs"))["runs"]) == 1
    assert app["ch"].app_in_hand(H) is None
    assert rules(app)["task_a1"]["nextRunAt"] == nxt and rules(app)["task_a1"]["status"] == "active"
    # paused: no timed run; set going again: its next time is worked out afresh
    assert js(req(app, "PATCH", "/app/rules/task_a1", {"status": "paused"}))["rule"]["status"] == "paused"
    app["e"]["clock"][0] += timedelta(days=8)
    time.sleep(0.3)
    assert len(prov.sent) == n
    got = js(req(app, "PATCH", "/app/rules/task_a1", {"status": "active", "title": "Mondays"}))["rule"]
    assert got["status"] == "active" and got["title"] == "Mondays" and got["nextRunAt"] > nxt
    # what a task cannot do yet is refused in words, never kept
    for body in ({"permission": "auto"}, {"access": {"history": True, "outside": True, "shared": False}},
                 {"allowed": [{"id": "a", "integration": "x", "action": "email.send"}]},
                 {"when": {"type": "input_event", "event": "item.saved"}}):
        code, _h, raw = req(app, "PATCH", "/app/rules/task_a1", body)
        assert code == 422, raw
    # removed: gone from the page, its chat stays
    assert req(app, "DELETE", "/app/rules/task_a1")[0] == 200
    assert "task_a1" not in rules(app)
    assert any(c["id"] == run["chatId"] for c in js(req(app, "GET", "/app/workspace"))["chats"])


def test_a_run_that_cannot_run_is_recorded_in_codes_words_and_says_nothing_in_a_chat(tasks, monkeypatch):
    app = tasks
    assert req(app, "POST", "/app/rules", task(when={"type": "schedule", "cron": "0 18 * * *", "timezone": "UTC"}))[0] == 200
    script(app, [[tu("search", {"query": "watercolor ideas"})], [ga(LEAD)]])
    prov = app["bot"].brain_provider
    marks = len(app["ch"].threads.get(H, []))
    monkeypatch.setattr(app["bot"], "_over_cap", lambda person: "daily")
    app["e"]["clock"][0] = datetime(2026, 11, 22, 18, 0, 30, tzinfo=timezone.utc)
    run = wait_run(app)[0]
    assert run["status"] == "failed" and "budget" in run["error"] and "turnId" not in run
    assert not prov.sent and len(app["ch"].threads.get(H, [])) == marks
    rec = rules(app)["task_a1"]
    assert rec["status"] == "active" and rec["nextRunAt"].startswith("2026-11-23T18:00")   # on to its next time
    # the model's turn ends with nothing the check lets through: failed, and no line of code's is kept as an answer
    monkeypatch.setattr(app["bot"], "_over_cap", lambda person: None)
    script(app, [[ga("You opened 9,999 watercolor videos last week.")]] * 6)
    app["e"]["clock"][0] = datetime(2026, 11, 23, 18, 0, 30, tzinfo=timezone.utc)
    runs = wait_run(app, n=2)
    assert runs[0]["status"] == "failed" and "turnId" not in runs[0] and runs[0]["error"]
    assert len(app["ch"].threads.get(H, [])) == marks
    assert "runsChatId" not in rules(app)["task_a1"]
    # everything paused: a recorded skip, and nothing asked
    script(app, [[tu("search", {"query": "watercolor ideas"})], [ga(LEAD)]])
    prov = app["bot"].brain_provider
    app["bot"].store.x("UPDATE people SET paused=1 WHERE handle=?", (H,))
    app["e"]["clock"][0] = datetime(2026, 11, 24, 18, 0, 30, tzinfo=timezone.utc)
    runs = wait_run(app, n=3)
    assert runs[0]["status"] == "failed" and "paused" in runs[0]["error"] and not prov.sent
    # "delete my data" takes the tasks with it
    app["bot"].store.delete_person_data(H)
    assert app["ch"].rules.tasks.rows(H) == []


def test_a_run_due_while_their_turn_is_being_answered_is_put_off_not_dropped(tasks):
    app = tasks
    assert req(app, "POST", "/app/rules", task(when={"type": "schedule", "cron": "0 18 * * *", "timezone": "UTC"}))[0] == 200
    seen = {}

    def first(messages):
        # their own turn is in hand: the task's time comes now, and the scheduler ticks beside it
        app["e"]["clock"][0] = datetime(2026, 11, 22, 18, 0, 30, tzinfo=timezone.utc)
        # from the scheduler's own thread: their message is being handled, so it returns at once, nothing written
        import threading
        box = {}
        t = threading.Thread(target=lambda: box.update(ran=app["ch"].tasks_tick(app["bot"].clock())))
        t0 = time.monotonic()
        t.start()
        t.join(timeout=5)
        seen["other"] = (box.get("ran"), time.monotonic() - t0 < 2,
                         app["ch"].rules.tasks.row(H, "task_a1")["nextRunAt"])
        seen["ran"] = app["ch"].tasks_tick(app["bot"].clock())     # (this thread holds their lock: put off, kept)
        seen["runs"] = app["ch"].rules.tasks.row(H, "task_a1")["runs"]
        seen["next"] = app["ch"].rules.tasks.row(H, "task_a1")["nextRunAt"]
        return [tu("search", {"query": "watercolor ideas"})]
    code, _h, ev = chat(app, steps=[first, [ga(LEAD)], [tu("search", {"query": "watercolor ideas"})], [ga(LEAD)]])
    assert ev[-1]["type"] == "done"
    assert seen["other"] == (0, True, "2026-11-22T18:00:00Z")
    assert seen["ran"] == 0 and seen["runs"] == [] and seen["next"].startswith("2026-11-22T18:02")     # put off, nothing started
    app["e"]["clock"][0] = datetime(2026, 11, 22, 18, 3, tzinfo=timezone.utc)
    run = wait_run(app)[0]
    assert run["status"] == "succeeded"
    assert rules(app)["task_a1"]["nextRunAt"].startswith("2026-11-23T18:00")
