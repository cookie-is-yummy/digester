"""mvp37 (DESIGN 35.11): after an answer of today's bot that showed items, the next messages that reach H2 are today's
for a short while, because only today's interpreter is handed that answer. Found on a founder's first run on their
own library: a message leaning on a search answer was answered from the whole history. Made-up library, made-up
messages, the fake provider and the fake interpreter only: no model call, no network, no money."""
import os
import sys
from datetime import timedelta

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import NOW, brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402
from mvp.tests.test_brain_r36_wire import wired, send, good, requests_sent, OCT_Q  # noqa: E402,F401

LEANS = "based on those, what else might i like that i have not saved?"
UNSUPPORTED = {"intent": "unsupported", "reply": "x"}


def todays_answer(wired, items=("rsave0", "rsave1", "rsave2"), minutes_ago=1):
    """An answer of today's bot on screen: a search of the saves that showed three made-up items."""
    bot = wired["bot"]
    run_id = bot.store.add_run(handle=H, kind="request", status="picked", n_candidates=3, n_picks=len(items))
    bot.store.set_last_answer(H, run_id, None, list(items), "watercolor ideas")
    bot.store.set_state(f"lastspec:{H}", {"text": "any watercolor ideas in my saves?"})
    at = wired["clock"][0] - timedelta(minutes=minutes_ago)
    bot.store.x("UPDATE last_answer SET at=? WHERE handle=?", (at.isoformat(), H))
    return bot


def test_a_message_after_todays_answer_with_items_is_todays(wired, capsys):
    bot = todays_answer(wired)
    capsys.readouterr()
    out, _calls, d = send(wired, LEANS, good(), UNSUPPORTED)
    assert d["site"] == "H2" and d["decision"] == "not_eligible" and d["reason"] == "todays_screen", d
    assert requests_sent(bot) == 0 and out                       # the model was not asked; today's bot replied
    assert "chat core: not asked (todays_screen); today's bot answers" in capsys.readouterr().err


def test_the_same_message_is_the_chat_cores_once_that_answer_is_old(wired):
    bot = todays_answer(wired, minutes_ago=31)
    _out, _calls, d = send(wired, LEANS, good(), UNSUPPORTED)
    assert d["site"] == "H2" and d["decision"] == "sent" and requests_sent(bot) > 0, d


def test_an_answer_of_todays_bot_that_showed_no_item_changes_nothing(wired):
    bot = todays_answer(wired, items=())
    _out, _calls, d = send(wired, LEANS, good(), UNSUPPORTED)
    assert d["decision"] == "sent" and requests_sent(bot) > 0, d


def test_a_history_question_by_todays_own_parse_is_still_the_chat_cores(wired):
    todays_answer(wired)
    out, _calls, d = send(wired, OCT_Q, good())
    assert d["site"] == "H1" and d["decision"] == "sent" and "Clip Factory" in out, d


def test_after_the_chat_cores_own_answer_its_follow_up_is_still_its_own(wired):
    bot = wired["bot"]
    _out, _calls, d = send(wired, OCT_Q, good())
    assert d["decision"] == "sent"
    wired["clock"][0] += timedelta(minutes=1)
    _out, _calls, d = send(wired, "and pan theory?", good(), {"intent": "follow_up", "question": "and pan theory?"})
    assert d["site"] == "H2" and d["decision"] == "sent" and requests_sent(bot) > 0, d


@pytest.mark.parametrize("at", [None, "2026-11-22T12:00:00"])
def test_a_last_answer_with_no_usable_time_changes_nothing(wired, at):
    bot = todays_answer(wired)
    bot.store.x("UPDATE last_answer SET at=? WHERE handle=?", (at, H))
    _out, _calls, d = send(wired, LEANS, good(), UNSUPPORTED)
    assert d["decision"] == "sent", d
