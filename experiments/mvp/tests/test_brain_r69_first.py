"""mvp69 (step 5): with MVP_READER_FIRST=1 the small reader reads ahead of the older interpreter. A message that
asks for no rule and nothing to be done goes to the chat core without the interpreter's request; anything else, and
any message the reader did not answer in time, goes on to the interpreter as before. Everything here is made up."""
import os
import sys
import time
from types import SimpleNamespace as NS

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import good, send, wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r65_reader import NOTHING, form  # noqa: E402
from mvp.tests.test_slice2 import H, note_spec  # noqa: E402

DOING_Q = "what did I save about setting up a home studio?"   # "setting up": a doing word; no history shape


class Reader2:
    """The reader's fake under its second prompt: `answer(message)` is the form, or None for a failed request."""
    def __init__(self, answer, wait=0.0):
        self.answer, self.sent, self.wait = answer if callable(answer) else (lambda m: answer), [], wait

    def send(self, system, tools, messages, max_tokens=None, timeout=None):
        from mvp.brain import reader as RD
        assert system == RD.SYSTEM_FIRST and tools == [RD.TOOL_FIRST]
        self.sent.append(messages[0]["content"])
        time.sleep(self.wait)
        got = self.answer(messages[0]["content"])
        if got is None:
            raise TimeoutError("down")
        return NS(cost_usd=0.0003, tool_uses=lambda: [{"name": "read_message", "input": got}])


def quiet(do_now=False, **more):
    return dict(form(**more) if more else NOTHING, do_now={"asked": do_now})


@pytest.fixture()
def first(smart, monkeypatch):
    monkeypatch.setenv("MVP_READER_FIRST", "1")
    monkeypatch.delenv("MVP_READER", raising=False)
    yield NS(e=smart, bot=smart["bot"])
    smart["bot"].brain_reader = None


# ---------------------------------------------------------------- the second prompt
def test_the_second_prompt_is_the_first_plus_one_mark_and_is_used_only_under_the_switch(monkeypatch):
    from mvp.brain import reader as RD
    monkeypatch.setenv("MVP_READER_FIRST", "0")
    assert not RD.first() and RD.entry() is RD.READER and RD.READER.prompt == "message_reader_v1"
    monkeypatch.setenv("MVP_READER_FIRST", "1")
    assert RD.first() and RD.entry() is RD.READER_FIRST and RD.READER_FIRST.prompt == "message_reader_v2"
    assert "four things" in RD.SYSTEM_FIRST and "Fourth, do_now" in RD.SYSTEM_FIRST
    assert RD.SYSTEM_FIRST.split("Fourth, do_now")[0].replace("four things", "three things") == \
        RD.SYSTEM.split("Call read_message once")[0]                 # nothing of the first prompt was reworded
    assert RD.TOOL_FIRST["input_schema"]["required"][-1] == "do_now" and "do_now" not in RD.TOOL["input_schema"]["properties"]
    # a form with no usable do_now counts as "asked": a gap in the form never sends a message to the chat core
    assert RD.read(Reader2(NOTHING), "x")["do_now"] is True
    assert RD.read(Reader2(dict(NOTHING, do_now={"asked": "no"})), "x")["do_now"] is True
    assert RD.read(Reader2(quiet()), "x")["do_now"] is False
    monkeypatch.setenv("MVP_READER", "0")
    assert not RD.first()                                            # no reader, so nothing reads first


def test_only_a_plain_question_goes_to_the_chat_core_and_every_doubt_goes_to_the_interpreter():
    from mvp import brainwire as BW
    q = "which videos did I save about sending cold emails?"

    def box(out, checked=None):
        out = dict(out, do_now=out["do_now"]["asked"])               # as reader.read hands it on
        return {"out": out, "checked": checked if checked is not None else
                {"rule_request": None, "rule_suggestion": None, "context": []}, "t0": time.monotonic()}
    assert BW.reader_route(q, True, box(quiet())) == ("chat", "question")
    assert BW.reader_route(q, True, box(quiet(do_now=True))) == ("interpreter", "do now")
    asked = quiet(request=("recurring", "words code dropped"))
    assert BW.reader_route(q, True, box(asked)) == ("interpreter", "rule")           # the ask stands without its quote
    assert BW.reader_route(q, True, box(quiet(), {"rule_request": {"quote": "x y", "kind": "once"}})) == \
        ("interpreter", "rule")
    assert BW.reader_route(q, True, {"out": None, "checked": None, "t0": time.monotonic()}) == ("interpreter", "no answer")
    assert BW.reader_route(q, True, None) == ("interpreter", "no reader")
    assert BW.reader_route("send it", True, box(quiet())) == ("interpreter", "shape")
    assert BW.reader_route("ok thanks a lot bot", True, box(quiet())) == ("interpreter", "shape")
    assert BW.reader_route("find me new videos about sending emails", False, box(quiet())) == ("interpreter", "new finds")
    assert BW.reader_route("find me new videos about sending emails", True, box(quiet())) == ("chat", "question")


# ---------------------------------------------------------------- in a turn
def test_a_question_with_a_doing_word_is_answered_without_the_interpreter(first):
    from mvp import brainwire as BW
    assert not BW.early_ok(DOING_Q)                                  # code alone would send it to the interpreter
    first.bot.brain_reader = rd = Reader2(quiet())
    out, calls, d = send(first.e, DOING_Q, good())
    assert d["decision"] == "sent" and d["site"] == "H2" and out, d
    assert "mvp_interpret" not in calls                              # the interpreter was never asked
    assert len(rd.sent) == 1                                         # one request: the turn read the same box
    assert d["rec"]["reader"]["prompt"] == "message_reader_v2" and d["rec"]["reader"]["answered"]


def test_a_rule_request_or_something_to_do_goes_on_to_the_interpreter(first):
    bot = first.bot
    remind = {"intent": "new_rule", "spec": note_spec({"type": "schedule", "times": ["09:00"], "days": ["MON"]},
                                                      "water the cactus")}
    msg = "every monday at 9 remind me to water the cactus"
    bot.brain_reader = rd = Reader2(quiet(request=("recurring", msg)))
    out, calls, _d = send(first.e, msg, None, form=remind)
    assert "mvp_interpret" in calls and len(bot.store.rules(H)) == 1 and "water the cactus" in out
    assert len(rd.sent) == 1
    bot.brain_reader = Reader2(quiet(do_now=True))
    _out, calls, _d = send(first.e, "add buy bread flour to my to-dos", None,
                           form={"intent": "todo_add", "todo_text": "buy bread flour"})
    assert "mvp_interpret" in calls


def test_a_reader_that_fails_or_is_slow_leaves_the_message_to_the_interpreter(first, monkeypatch):
    from mvp import brainwire as BW
    bot = first.bot
    ask = {"intent": "ask", "spec": {"when": {"type": "now"}, "content": {"goal": "channels", "searches": ["channels"]}}}
    bot.brain_reader = Reader2(None)
    _out, calls, _d = send(first.e, DOING_Q, good(), form=ask)
    assert "mvp_interpret" in calls
    monkeypatch.setattr(BW, "READER_FIRST_S", 0.05)
    first.e["clock"][0] = first.e["clock"][0].replace(minute=(first.e["clock"][0].minute + 1) % 60)
    bot.brain_reader = Reader2(quiet(), wait=0.4)
    _out, calls, _d = send(first.e, DOING_Q, good(), form=ask)
    assert "mvp_interpret" in calls


def test_with_a_preview_open_the_reader_is_not_asked_and_the_interpreter_reads_the_edit(first):
    bot = first.bot
    bot.store.set_pending(H, "confirm_rule", {"text": "every monday send me a recipe", "run_id": None, "spec": {
        "when": {"type": "schedule", "times": ["09:00"], "days": ["MON"]}, "content": {"goal": "a recipe"}}},
        at=first.e["clock"][0])
    bot.brain_reader = rd = Reader2(quiet())                         # it would have said: nothing to do
    edit = {"intent": "chat", "reply": "ok"}
    _out, calls, _d = send(first.e, "could it come at eight in the evening instead", None, form=edit)
    assert "mvp_interpret" in calls and rd.sent == []


def test_with_the_switch_off_the_interpreter_reads_such_a_message_as_before(smart, monkeypatch):
    monkeypatch.setenv("MVP_READER_FIRST", "0")
    ask = {"intent": "ask", "spec": {"when": {"type": "now"}, "content": {"goal": "channels", "searches": ["channels"]}}}
    _out, calls, _d = send(smart, DOING_Q, good(), form=ask)
    assert "mvp_interpret" in calls


def test_the_routing_eval_scores_each_arm_and_its_set_is_made_up_and_labelled():
    from mvp import eval_first as EF
    rows = EF.load()
    assert len(rows) >= 40 and {r["route"] for r in rows} == {"chat", "interpreter"}
    assert len({r["id"] for r in rows}) == len(rows)
    b = EF.before(rows)
    assert b["lost"] == []                         # code alone loses no rule or doing line of the set
    assert len(b["slow"]) >= 10                    # and sends many plain questions the slow way: what the reader is for
    os.environ["MVP_READER_FIRST"] = "1"
    try:
        perfect = Reader2(lambda m: quiet(do_now=False))
        a = EF.after([r for r in rows if r["route"] == "chat"], provider=perfect)
        assert a["lost"] == [] and a["slow"] == [] and a["prompt"] == "message_reader_v2"
        every = EF.after(rows, provider=Reader2(lambda m: quiet(do_now=False)))
        assert len(every["lost"]) >= 15            # a reader that marks nothing loses them: the number to watch
    finally:
        os.environ.pop("MVP_READER_FIRST", None)


def test_reader_first_is_on_unless_it_is_turned_off(monkeypatch):
    from mvp.brain import reader as RD
    monkeypatch.setattr(RD, "on", lambda: True)
    monkeypatch.delenv("MVP_READER_FIRST", raising=False)
    assert RD.first() and RD.entry() is RD.READER_FIRST          # mvp71: the default, since A-035 was accepted
    monkeypatch.setenv("MVP_READER_FIRST", "0")
    assert not RD.first() and RD.entry() is RD.READER
