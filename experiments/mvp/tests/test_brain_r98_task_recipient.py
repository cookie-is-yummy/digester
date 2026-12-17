"""mvp98: a task whose prompt asks for an email to someone else never becomes an ask to email the person themselves
(the eval's row k11). Code only: no model calls."""
import json
import os
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
EXP = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, EXP)


def _rows():
    with open(os.path.join(EXP, "mvp", "evalset", "task_prompts.jsonl"), encoding="utf-8") as f:
        return [json.loads(x) for x in f if x.strip()]


def test_no_prompt_that_should_ask_is_held_back_and_the_one_to_a_sister_is():
    from mvp.brain.tools import names_another_recipient as other
    rows = _rows()
    assert len(rows) == 12
    for r in rows:
        if r["asks"]:
            assert not other(r["text"]), r["id"]            # an email to themselves is still asked for
    assert other(next(r["text"] for r in rows if r["id"] == "k11"))


@pytest.mark.parametrize("text, held", [
    ("Send the overview to me by email.", False),
    ("Email this to my own address every Friday.", False),
    ("Email me my top channels and add a reminder to my calendar.", False),
    ("Mail it to my inbox.", False),
    ("Email it to Sam.", True),
    ("Forward the best one to my brother.", True),
    ("Email my team the three best saves.", True),
    ("Send it to someone@example.com.", True),
    ("Email the list to my friend.", True),
])
def test_who_the_email_is_for(text, held):
    from mvp.brain.tools import names_another_recipient as other
    assert other(text) is held


# ---------- wired: through the task's run, with the ask switched on ----------
from mvp.tests.test_mvp import compose_picks, env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import LEAD, SAVES_Q, app, chat, ga, script, tu  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import req  # noqa: E402
from mvp.tests.test_brain_r86_tasks import AT, js, rules, task, wait_run  # noqa: E402
from mvp.tests.test_slice2 import H  # noqa: E402
from mvp.tests.test_brain_r89_task_ask import asks, emails, fire  # noqa: E402,F401


def test_a_run_whose_prompt_sends_mail_to_someone_else_never_waits_with_an_ask(asks):
    text = SAVES_Q + " Email it to my sister."
    steps = [[tu("search", {"query": "watercolor ideas"})], [tu("propose_email", {"quote": "email it to my sister"})],
             [ga(LEAD)]]
    run = fire(asks, steps=steps, text=text)
    assert run["status"] == "succeeded" and "request" not in run and emails(asks) == []
    back = json.dumps(asks["bot"].brain_provider.sent[-1][2])
    assert "only ever emails the person themselves" in back          # the model was told why


def test_the_same_run_asking_for_itself_still_waits(asks):
    run = fire(asks)
    assert run["status"] == "waiting" and run["request"]["action"] == "email.send"
