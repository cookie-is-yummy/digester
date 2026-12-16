"""mvp112 (the outside review of 15 Dec): the prompt that tells the model an ask only for something from outside
the history leaves the history alone, behind its own switch, and the eval that measures it. Every message is made up."""
import json
import os
import subprocess
import sys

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
    assert RULE in added and "allow web search" in added and len(new) - len(old) == 10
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
