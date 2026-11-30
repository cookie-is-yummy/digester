"""mvp38 (DESIGN 36.6): an answer of the shape the second slice is for (an overview across what was found, one pick
with a reason from what they said and from their history, every item cited) passes the check and goes out with its
sources. The model's part is scripted here: this proves the pipeline can carry such an answer, not that the model
writes one. Made-up library and messages: no model call, no network, no money."""
import os
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import NOW, brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402
from mvp.tests.test_brain_r36_wire import ga, send, tu, wired  # noqa: E402,F401
from mvp.tests.test_brain_r38_search import ASK  # noqa: E402

MSG = "i'm still a beginner at painting, any watercolor ideas in my saves?"
LEAD = "You have at least 3[r1.found.by_platform.youtube] watercolor lessons saved on YouTube."
PICK = ("For a start, Watercolor portrait lesson 1[r1.items[0]] fits best: you said you are \"still a beginner at "
        "painting\", and it was saved on 3 October 2026[r1.items[0].when] and not opened since, as far as your "
        "history shows.")
NEXT = "Watercolor portrait lesson 2[r1.items[1]] is the next one from Wet Paper[r1.items[1].channel]."


def script(lead=LEAD, points=(PICK, NEXT), **kw):
    return [[tu("remember", {"category": "skill", "quote": "i'm still a beginner at painting"}),
             tu("search", {"query": "watercolor portrait", "how": "saved", "window": None, "limit": 3})],
            [ga(lead, list(points), **kw)]]


def test_the_whole_answer_goes_out_with_its_sources_and_the_line_is_kept(wired, monkeypatch):
    from mvp.brain import notes as NT
    from mvp.selftest import WordPool
    monkeypatch.setenv("MVP_BRAIN_NEXT", "1")
    wired["bot"].pool = WordPool()
    out, _c, d = send(wired, MSG, script(items=[{"ref": "r1.items[0]", "note": None}, {"ref": "r1.items[1]", "note": None}]), ASK)
    assert d["decision"] == "sent" and d["rec"]["lead_source"] == "model", (d["reason"], d["rec"]["events"], d["rec"]["verdicts"])
    assert "at least 3 watercolor lessons saved on YouTube" in out
    assert 'you said you are "still a beginner at painting"' in out and "not opened since" in out
    assert out.count("https://www.youtube.com/watch?v=") == 2
    src = d["rec"]["sources"]
    assert src["counts"] == {"items": 3, "results": 0} and src["chips"] == [{"platform": "youtube", "items": 3}]
    assert all(x["refs"] for x in src["sentences"]) and len(src["sentences"]) == 3   # every sentence has a source
    assert [s["via"] for s in src["sources"]].count("found") >= 1
    assert [x["quote"] for x in NT.load(wired["bot"].store, H)["told"]] == ["i'm still a beginner at painting"]


def test_a_wrong_count_in_the_overview_is_refused(wired, monkeypatch):
    from mvp.selftest import WordPool
    monkeypatch.setenv("MVP_BRAIN_NEXT", "1")
    wired["bot"].pool = WordPool()
    bad = LEAD.replace("at least 3", "at least 7")
    out, _c, d = send(wired, MSG, script(bad, [NEXT]) + script(bad, [NEXT])[1:], ASK)
    assert "at least 7" not in out and d["rec"]["lead_source"] != "model"


def test_the_new_prompt_is_read_only_with_its_switch(monkeypatch):
    from mvp import brainwire as BW
    assert BW.prompt_version() == "brain_v4d" and "Picking something for them" not in BW.system_text()
    monkeypatch.setenv("MVP_BRAIN_NEXT", "1")
    assert BW.prompt_version() == "brain_v5" and "Picking something for them" in BW.system_text()
    monkeypatch.setenv("MVP_BRAIN_PROMPT5", "0")
    assert BW.prompt_version() == "brain_v4d"
