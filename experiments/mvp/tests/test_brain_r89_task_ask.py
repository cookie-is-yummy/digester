"""mvp89 (A-045 stage 2): a task's run may ask to email its own answer to the person. The run then waits with the
request; "allow once" sends that answer, once, through the action registry; "deny" sends nothing; "always" is stage
3 and is refused. A run is never the answer "email me that" acts on in their own chat."""
import json
import os
import sys
from datetime import datetime, timezone

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from mvp.tests.test_mvp import compose_picks, env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import LEAD, SAVES_Q, app, chat, ga, script, tu  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import req  # noqa: E402
from mvp.tests.test_brain_r86_tasks import AT, js, rules, task, wait_run  # noqa: E402
from mvp.tests.test_slice2 import H  # noqa: E402

ASKS = SAVES_Q + " Email it to me."
STEPS = [[tu("search", {"query": "watercolor ideas"})], [tu("propose_email", {"quote": "email it to me"})], [ga(LEAD)]]
SIX = datetime(2026, 11, 22, 18, 0, 30, tzinfo=timezone.utc)


@pytest.fixture()
def asks(app, monkeypatch):
    monkeypatch.setenv("MVP_TASKS", "1")
    monkeypatch.setenv("MVP_TASK_ACTIONS", "1")
    app["bot"].store.set_email(H, "me@example.invalid", verified=True)
    return app


def fire(app, steps=STEPS, text=ASKS, ident="task_a1", when=None):
    assert req(app, "POST", "/app/rules", task(ident, text=text, when=when))[0] == 200
    script(app, steps)
    app["e"]["clock"][0] = SIX
    return wait_run(app, ident)[0]


def answer(app, run, how, request=None, ident="task_a1"):
    rid = request or (run.get("request") or {}).get("id")
    return req(app, "POST", f"/app/rules/{ident}/runs/{run['id']}/answer", {"requestId": rid, "answer": how})


def emails(app):
    return [r for r in app["bot"].store.outbox(H) if r["kind"] == "email"]


def test_with_the_second_switch_off_the_ask_is_not_offered_and_a_run_never_waits(app, monkeypatch):
    monkeypatch.setenv("MVP_TASKS", "1")
    app["bot"].store.set_email(H, "me@example.invalid", verified=True)
    run = fire(app)
    names = {t["name"] for t in app["bot"].brain_provider.sent[0][1]}
    assert "propose_email" not in names and "search" in names
    assert run["status"] == "succeeded" and "request" not in run and emails(app) == []
    assert answer(app, run, "allow_once", "rq_x")[0] == 404


def test_a_normal_turn_is_never_offered_the_ask_and_cannot_call_it(asks):
    app = asks
    code, _h, ev = chat(app, prompt=ASKS, steps=STEPS)
    names = {t["name"] for t in app["bot"].brain_provider.sent[0][1]}
    assert code == 200 and "propose_email" not in names
    assert emails(app) == []


def test_a_run_that_asks_waits_with_the_request_and_allow_once_sends_that_answer_once(asks):
    app = asks
    st = app["bot"].store
    chat(app)                                                  # an answer of their own chat, to be left as it is
    mine = st.last_answer(H)
    run = fire(app)
    names = {t["name"] for t in app["bot"].brain_provider.sent[0][1]}
    assert "propose_email" in names and not names & {"propose_send", "propose_rule", "remember", "edit_context"}
    assert run["status"] == "waiting" and run["request"]["integration"] == "email"
    assert run["request"]["action"] == "email.send" and run["request"]["detail"] == "Email this answer to your own address"
    assert emails(app) == []                                   # nothing went before the yes
    assert st.last_answer(H) == mine                           # "email me that" in their chat is still their answer
    turns = js(req(app, "GET", f"/app/workspace/chats/{run['chatId']}/turns"))["turns"]
    assert "Watercolor portrait lesson 1" in json.dumps(turns[0]["blocks"])        # they can read what would go
    assert answer(app, run, "always")[0] == 422 and answer(app, run, "sometimes")[0] == 422
    assert answer(app, run, "allow_once", "rq_other")[0] == 404
    assert js(req(app, "GET", "/app/rules/task_a1/runs"))["runs"][0]["status"] == "waiting"
    code, _h, raw = answer(app, run, "allow_once")
    done = json.loads(raw)
    assert code == 200 and done["status"] == "succeeded" and "request" not in done
    assert done["summary"].startswith("Answered") and "email" in done["summary"].lower()
    sent = emails(app)
    assert len(sent) == 1
    with open(sent[0]["path"], encoding="utf-8", errors="replace") as f:
        body = f.read()
    assert "Watercolor portrait lesson 1" in body and "me@example.invalid" in body
    # a second press, or the same request again: the run as it ended, and still one email
    again = answer(app, run, "allow_once")
    assert again[0] == 200 and json.loads(again[2]) == done and len(emails(app)) == 1
    assert answer(app, run, "deny")[0] == 200 and len(emails(app)) == 1
    assert st.last_answer(H) == mine


def test_deny_sends_nothing_and_the_answer_stays(asks):
    app = asks
    run = fire(app)
    code, _h, raw = answer(app, run, "deny")
    done = json.loads(raw)
    assert code == 200 and done["status"] == "succeeded" and "not sent" in done["summary"] and emails(app) == []
    assert done["turnId"] == run["turnId"]
    assert answer(app, run, "allow_once")[0] == 200 and emails(app) == []      # the ask is over


def test_a_quote_that_is_not_the_tasks_own_words_holds_nothing(asks):
    app = asks
    steps = [[tu("search", {"query": "watercolor ideas"})], [tu("propose_email", {"quote": "send this to my inbox"})],
             [ga(LEAD)]]
    run = fire(app, steps=steps, text=SAVES_Q)                 # the task never asked for an email
    assert run["status"] == "succeeded" and "request" not in run and emails(app) == []


def test_with_no_confirmed_address_nothing_waits_and_the_run_says_so_in_codes_words(asks):
    app = asks
    app["bot"].store.set_email(H, "me@example.invalid", verified=False)
    run = fire(app)
    assert run["status"] == "succeeded" and "request" not in run
    assert run["summary"] == "Answered. It asked to email this, and you have no confirmed address."


def test_paused_or_unconfirmed_at_the_time_of_the_yes_sends_nothing(asks):
    app = asks
    run = fire(app)
    app["bot"].store.set_email(H, "me@example.invalid", verified=False)
    code, _h, raw = answer(app, run, "allow_once")
    done = json.loads(raw)
    assert code == 200 and done["status"] == "failed" and "confirmed" in done["error"] and emails(app) == []


def test_an_ask_nobody_answered_ends_at_the_tasks_next_run(asks):
    app = asks
    when = {"type": "schedule", "cron": "0 18 * * *", "timezone": "UTC"}
    run = fire(app, when=when)
    assert run["status"] == "waiting"
    script(app, [[tu("search", {"query": "watercolor ideas"})], [ga(LEAD)]])
    app["e"]["clock"][0] = datetime(2026, 11, 23, 18, 0, 30, tzinfo=timezone.utc)
    runs = wait_run(app, n=2)
    assert [r["status"] for r in runs] == ["succeeded", "succeeded"] and "request" not in runs[1]
    assert "nobody answered" in runs[1]["summary"]
    assert answer(app, run, "allow_once")[0] == 404 and emails(app) == []


def test_a_first_ever_run_leaves_no_empty_state_behind_and_a_chat_after_it_answers(asks):
    app = asks
    st = app["bot"].store
    none = object()
    assert st.last_answer(H) is None
    run = fire(app)
    assert run["status"] == "waiting" and st.last_answer(H) is None
    assert all(st.get_state(f"{k}:{H}", none) is none for k in ("lines", "linekinds", "facts"))
    code, _h, ev = chat(app)                                   # their own chat, after the run: answered as ever
    assert code == 200 and st.last_answer(H) is not None
    assert ev[-1]["type"] == "done" and any(e.get("type") == "text" and e.get("text") for e in ev)


def test_with_the_switch_turned_off_since_a_yes_sends_nothing_and_a_no_still_ends_it(asks, monkeypatch):
    app = asks
    run = fire(app)
    monkeypatch.delenv("MVP_TASK_ACTIONS")
    listed = js(req(app, "GET", "/app/rules/task_a1/runs"))["runs"][0]
    assert listed["status"] == "waiting"
    assert answer(app, run, "allow_once")[0] == 409 and emails(app) == []
    code, _h, raw = answer(app, run, "deny")
    assert code == 200 and json.loads(raw)["status"] == "succeeded" and emails(app) == []


def test_words_of_the_task_that_name_no_email_start_no_ask(asks):
    app = asks
    steps = [[tu("search", {"query": "watercolor ideas"})], [tu("propose_email", {"quote": "watercolor ideas"})],
             [ga(LEAD)]]
    run = fire(app, steps=steps)                               # the quote is in the task, and is no ask
    assert run["status"] == "succeeded" and "request" not in run and emails(app) == []
