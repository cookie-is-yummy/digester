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
