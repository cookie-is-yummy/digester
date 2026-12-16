"""mvp112 (the outside review of 15 Dec): the prompt that tells the model an ask only for something from outside
the history leaves the history alone, behind its own switch, and the eval that measures it. Every message is made up."""
import json
import os
import subprocess
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
EXP = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, EXP)
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import ga, tu, wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import ORIGIN, app  # noqa: E402,F401

PROMPTS = os.path.join(os.path.dirname(HERE), "prompts")
RULE = "When the message asks only for something from outside their history"


def test_the_measured_prompt_runs_until_the_switch_is_set_and_the_offer_keeps_its_own(app, monkeypatch):
    from mvp import brainwire as BW
    monkeypatch.setenv("MVP_BRAIN_PROMPT", "brain_v10")           # the tests' own default is the older prompt
    assert BW.prompt_version() == "brain_v10" and RULE not in BW.system_text()
    monkeypatch.setenv("MVP_BRAIN_SCOPE", "1")
    assert BW.prompt_version() == "brain_v12" and RULE in BW.system_text()
    monkeypatch.setenv("MVP_BRAIN_SUGGEST", "1")                  # A-058's prompt was measured without the rule
    assert BW.prompt_version() == "brain_v11"
    monkeypatch.delenv("MVP_BRAIN_SUGGEST")
    monkeypatch.setenv("MVP_BRAIN_PROMPT", "brain_v9")            # the older prompt, asked for by name, stays itself
    assert BW.prompt_version() == "brain_v9"


def test_the_new_prompt_is_the_measured_one_with_lines_added_and_none_changed():
    old = open(os.path.join(PROMPTS, "brain_v10.md"), encoding="utf-8").read().split("\n")
    new = open(os.path.join(PROMPTS, "brain_v12.md"), encoding="utf-8").read().split("\n")
    it = iter(new)
    assert all(line in it for line in old)                        # every old line, in order
    added = "\n".join(new[k] for k in range(len(new)) if new[k] not in old)
    assert RULE in added and "allow web search" in added and len(new) - len(old) == 11
    for tool in ("find", "breakdown", "timeline", "changes", "compare", "first_last", "items", "search", "learned",
                 "similar_channels"):
        assert tool in added                                       # each tool that reads their items is named


def test_the_evals_lines_are_made_up_and_cover_each_kind_with_and_without_web_search():
    rows = [json.loads(x) for x in open(os.path.join(os.path.dirname(HERE), "evalset", "scope_prompts.jsonl"),
                                        encoding="utf-8") if x.strip()]
    assert len({r["id"] for r in rows}) == len(rows) and {r["kind"] for r in rows} == {"outside", "history", "both"}
    for kind in ("outside", "history"):
        assert {r["web"] for r in rows if r["kind"] == kind} == {True, False}


def test_the_eval_runs_dry_and_marks_what_was_read(tmp_path):
    envs = {k: v for k, v in os.environ.items() if not k.startswith("MVP_") and not k.endswith("_API_KEY")}
    for flag, version in (("--before", "brain_v10"), ("--skip-web", "brain_v12")):
        out = tmp_path / version
        r = subprocess.run([sys.executable, "-m", "mvp.eval_scope", "--dry", flag, "--out", str(out)], cwd=EXP,
                           env=dict(envs, TMPDIR=str(tmp_path)), capture_output=True, text=True, timeout=300)
        assert r.returncode == 0, r.stderr[-2000:]
        got = json.loads((out / "scope.json").read_text())
        assert got["prompt"] == version and got["dry"] is True
        rows = {x["id"]: x for x in got["rows"]}
        assert ("w01" in rows) == (flag == "--before")
        # the dry model searches their items every time: an outside line is marked wrong, a history line right
        assert rows["o01"]["tools"] == ["search"] and rows["o01"]["marks"]["right"] is False
        assert rows["o01"]["marks"]["told"] is False and rows["h01"]["marks"]["right"] is True
        assert rows["m02"]["marks"]["right"] is None and rows["h01"]["marks"]["told"] is None
        # web_search is offered to the model exactly where the line's person allowed it
        assert all(x["marks"]["web_as_set"] is True for x in got["rows"])
        assert rows["o01"]["offered_web"] is False and ("w01" not in rows or rows["w01"]["offered_web"] is True)


# ---------------------------------------------------------------- what the new rule asks for is let out by code
NOT_ON = ("Web search is not on, so I did not look anything up. Say \"allow web search\" and I will search the web "
          "for this.")
OUTSIDE_ASK = "Find me a web article about how sleep affects memory. Leave my history out of it."


def scoped(app, monkeypatch):
    from mvp.tests.test_brain_r61_app_api import chat
    monkeypatch.setenv("MVP_BRAIN_PROMPT", "brain_v10")
    monkeypatch.setenv("MVP_BRAIN_SCOPE", "1")
    monkeypatch.setenv("MVP_WEB_SEARCH", "1")
    return chat


def test_an_answer_that_read_nothing_and_says_how_to_allow_web_search_goes_out_in_the_models_words(app, monkeypatch):
    chat = scoped(app, monkeypatch)
    code, _h, ev = chat(app, prompt=OUTSIDE_ASK, steps=[[ga(NOT_ON)]])
    said = " ".join(e["text"] for e in ev if e["type"] == "text")
    assert code == 200 and ev[-1]["type"] == "done" and said.strip() == NOT_ON
    system, tools, _m = app["bot"].brain_provider.sent[0]
    assert "When the message asks only for something from outside their history" in json.dumps(system)
    assert "web_search" not in [t["name"] for t in tools]         # they have not allowed it
    assert not [e for e in ev if e["type"] == "media"]
    assert len(app["bot"].brain_provider.sent) == 1               # let out as written: no round to reword it


@pytest.mark.parametrize("scope", ["1", "0"])                   # the check is the same under the measured prompt
def test_the_sentence_that_allows_web_search_passes_the_check_however_the_answer_leads_up_to_it(app, monkeypatch,
                                                                                               scope):
    chat = scoped(app, monkeypatch)
    monkeypatch.setenv("MVP_BRAIN_SCOPE", scope)
    for line in ('Web search is not on. You can say "allow web search" and I will look for an article.',
                 'Web search is not on. Say "allow web search" to turn it on.',
                 "I can't search the web yet. If you say “allow web search”, I'll find one for you.",
                 'Web search is on. Say "stop web search." to end it.'):
        code, _h, ev = chat(app, prompt=OUTSIDE_ASK, steps=[[ga(line)]])
        assert code == 200 and " ".join(e["text"] for e in ev if e["type"] == "text").strip() == line, line
    # any other quoted words are still a title that a result must hold, and a name before them still a name
    code, _h, ev = chat(app, prompt=OUTSIDE_ASK, steps=[[ga('Read "The Made Up Book of Sleep" first.')], [ga("Okay.")]])
    assert "Made Up Book" not in " ".join(e["text"] for e in ev if e["type"] == "text")
    assert "failed the check" in json.dumps(app["bot"].brain_provider.sent[1][2])


def test_web_search_is_offered_after_each_way_of_allowing_it(app, monkeypatch):
    chat = scoped(app, monkeypatch)
    from mvp.tests.test_brain_r61_app_api import call
    from mvp.tests.test_slice2 import H

    def offered():
        chat(app, prompt=OUTSIDE_ASK, steps=[[ga(NOT_ON)]])
        return "web_search" in [t["name"] for t in app["bot"].brain_provider.sent[0][1]]
    assert offered() is False
    # the sentence the prompt tells the model to give them, typed in the chat
    code, _h, ev = chat(app, prompt="allow web search", steps=[])
    assert code == 200 and app["bot"].brain_provider.sent == []   # code answers it
    assert offered() is True
    chat(app, prompt="stop web search", steps=[])
    assert offered() is False
    # the switch on the app's settings page
    code, _h, _t = call(app, "/app/settings", {"web": {"consent": True}}, method="PATCH")
    assert code == 200 and offered() is True
