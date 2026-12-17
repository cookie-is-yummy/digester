"""mvp102: a scheduled task made in the app keeps the model picked for it, and its runs follow it."""
import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from mvp.tests.test_mvp import compose_picks, env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import LEAD, app, call, chat, events, ga, script, tu  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import req  # noqa: E402
from mvp.tests.test_brain_r79_runnow import run as run_now  # noqa: E402
from mvp.tests.test_brain_r86_tasks import js, rules, task, tasks  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402

WEEKLY = {"type": "schedule", "cron": "0 9 * * 1"}


def test_with_the_pickers_off_a_task_with_a_model_is_refused_as_before(tasks):
    code, _h, raw = req(tasks, "POST", "/app/rules", task(when=WEEKLY, model="sonnet-5.5"))
    assert code == 422 and b"no model to choose" in raw
    assert "task_a1" not in rules(tasks)


def test_a_task_keeps_its_model_and_its_run_follows_it(tasks, monkeypatch):
    from mvp import brainwire as BW
    app = tasks
    monkeypatch.setenv("MVP_APP_PICKERS", "1")
    # a model the chat's own list does not hold is refused, and nothing is kept
    for bad in ("fable-5.2", "claude-opus-5-5", 7):
        code, _h, raw = req(app, "POST", "/app/rules", task(when=WEEKLY, model=bad))
        assert code == 422 and b"cannot run on that model" in raw
    assert "task_a1" not in rules(app)
    got = js(req(app, "POST", "/app/rules", task(when=WEEKLY, model="opus-5.5")))["rule"]
    assert got["model"] == "opus-5.5" and rules(app)["task_a1"]["model"] == "opus-5.5"
    scopes, real = [], BW.turn_scope
    monkeypatch.setattr(BW, "turn_scope", lambda bot, h, scope=None, *a, **k: (
        scopes.append(scope) if isinstance(scope, dict) and scope.get("task") else None, real(bot, h, scope, *a, **k))[1])
    script(app, [[tu("search", {"query": "watercolor ideas"})], [ga(LEAD)]])
    code, ran = run_now(app, "task_a1", "key_mh2k9x1ab3f")
    assert code == 200 and ran["run"]["status"] == "succeeded", ran
    # the run's pick: the API's name for it, and Opus held to its top effort
    assert len(scopes) == 1 and scopes[0]["pick"]["model"] == "claude-opus-5-5"
    assert scopes[0]["pick"]["effort"] in (None, "low", "medium")
    assert scopes[0]["outside"] is False and scopes[0]["permission"] == "manual"
    # changed, then cleared: the default runs again
    assert js(req(app, "PATCH", "/app/rules/task_a1", {"model": "haiku-5.5"}))["rule"]["model"] == "haiku-5.5"
    assert "model" not in js(req(app, "PATCH", "/app/rules/task_a1", {"model": None}))["rule"]
    script(app, [[tu("search", {"query": "watercolor ideas"})], [ga(LEAD)]])
    assert run_now(app, "task_a1", "key_mh2k9x1ab3g")[0] == 200
    assert len(scopes) == 2 and "pick" not in scopes[1]
