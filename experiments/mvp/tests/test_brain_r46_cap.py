"""mvp46: the per-person daily cap of the one-switch version, and the page's line when it answered."""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r40_smart import H  # noqa: E402


def test_the_daily_cap_is_higher_in_the_one_switch_version_unless_set(monkeypatch):
    from mvp import config
    monkeypatch.delenv("MVP_DAILY_CAP_USD", raising=False)
    monkeypatch.delenv("MVP_SMART", raising=False)
    assert config.daily_cap() == config.DAILY_CAP_USD
    monkeypatch.setenv("MVP_SMART", "1")
    assert config.daily_cap() == config.DAILY_CAP_SMART_USD > config.DAILY_CAP_USD
    monkeypatch.setenv("MVP_DAILY_CAP_USD", "2")
    assert config.daily_cap() == config.DAILY_CAP_USD


def test_the_page_is_told_which_limit_answered(smart):
    notes = {}
    rt = type("RT", (), {})()
    from mvp import runtime as RTM
    ch = type("Ch", (), {"core": {}, "core_note": lambda self, h, n: notes.__setitem__(h, n)})()
    rt.channel = ch
    RTM.Runtime._older_note(rt, H, {"intent": "over_cap"})
    assert "daily spending limit" in notes[H]["words"] and "MVP_DAILY_CAP_USD" in notes[H]["words"]


def test_the_eval_run_can_send_the_one_switch_version_with_a_named_prompt(smart):
    from mvp import eval_brain as E
    got = E.smart_setup("brain_v8")
    prov, system, tools, kw, settings = got
    with open(os.path.join(os.path.dirname(HERE), "prompts", "brain_v8.md"), encoding="utf-8") as f:
        assert system == f.read() == kw["system"]
    names = [t["name"] for t in tools]
    assert "similar_channels" in names and "outside_search" not in names and "web_search" not in names
    assert prov.model == "claude-sonnet-5-5" and prov.prompt_version == "brain_v8" and prov.purpose == "brain_eval"
    assert settings["smart"] and settings["prompt_version"] == "brain_v8" and kw["rounds"] == settings["rounds"] == 8
    assert kw["check"].name == "values"
    assert E.smart_setup()[4]["prompt_version"] == "brain_v9"
    assert isinstance(E.smart_setup("no_such_prompt"), str) and isinstance(E.smart_setup("../x"), str)


def test_the_check_stays_fast_with_a_real_librarys_tens_of_thousands_of_channel_names():
    """A check once ran one whole-word search per channel name per sentence: about 18 s an answer on 30,000 names."""
    import random
    import time
    from mvp.brain import planted as P, verify as V
    rnd = random.Random(1)
    words = "alpha beta gamma delta studio daily official music kitchen lab world news art talk craft code".split()
    big = sorted({" ".join(rnd.choice(words).title() + str(rnd.randint(0, 999)) for _ in range(rnd.randint(1, 3)))
                  for _ in range(30000)})
    data = P.load()
    cases = [c for c in data["cases"] if not c.get("forms")][:12]

    def run(extra):
        out = []
        for c in cases:
            t = c.get("turn") or {}
            turn = V.Turn(message=t.get("message", ""), unlock=t.get("unlock"),
                          names=list(t.get("names") or []) + extra,
                          sensitive_names=list(t.get("sensitive_names") or []) + [x + " Hidden" for x in extra[:5000]])
            v = V.check_answer(c["form"], V.Ledger(data["ledgers"][c["ledger"]]), turn, mode="values")
            out.append([(o.where, o.index, o.kept, tuple(o.reasons), o.sent) for o in v.outcomes])
        return out
    small = run([])
    t0 = time.monotonic()
    assert run(big) == small                     # names that are in no sentence change no verdict
    assert time.monotonic() - t0 < 12 * 1.0      # under a second a check (it was about 18)
    # a name of the library that IS in the sentence is still found as a whole word, the longest first
    idx = {}
    assert V._name_spans("I like Alpha1 Studio2 and alpha1s today", idx, big + ["Alpha1 Studio2", "Alpha1"]) == \
        [(7, 21, "alpha1 studio2"), (26, 33, "alpha1")]
    assert V._name_spans("an alphabet", idx, ["Alpha"]) == []
