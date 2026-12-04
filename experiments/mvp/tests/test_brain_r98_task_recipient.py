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
