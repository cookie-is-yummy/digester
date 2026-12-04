"""mvp96 (app-branch W-B6, A-013 F15): a project's memory is read whole, and past 30 lines its repeats are
suggested for removal. The model names lines; code checks; nothing goes without the person's yes."""
import json
import os
import sys

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from mvp.tests.test_mvp import compose_picks, env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import app  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import ch, kept, req  # noqa: E402,F401
from mvp.tests.test_brain_r64_notes import add, chg, ported  # noqa: E402,F401
from mvp.tests.test_brain_r76_project import scoped, ten  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402

N = 34


def P():
    from mvp.brain import provider
    return provider


def model(d, *forms):
    prov = P().FakeProvider([[P().tool_use("tidy", f)] if isinstance(f, dict) else f for f in forms])
    d["bot"].brain_memory_tidy = prov
    return prov


def js(got):
    return got[0], json.loads(got[2])


@pytest.fixture()
def proj(app, monkeypatch):
    """A project with 34 lines of its own, one line of another project, and one general line."""
    monkeypatch.setenv("MVP_MEMORY_TIDY", "1")
    for pid in ("p_a", "p_b"):
        assert req(app, "POST", "/app/workspace/changes", ch(type="project.create", project={"id": pid, "name": pid}))[0] == 200
    parts = [add(f"ctu_n{n:02d}", f"Trip fact number {n}", position=f"a{n:03d}", project="p_a") for n in range(N - 2)]
    parts += [add("ctu_w1", "Leaves on the ninth of May", "working_toward", position="a001", project="p_a"),
              add("ctu_w2", "Departure is 9 May", "working_toward", position="a002", project="p_a"),
              add("ctu_other", "A line of the other project", project="p_b"),
              add("ctu_gen", "A general line")]
    assert req(app, "POST", "/app/context/changes", chg(*parts))[0] == 200
    return app


def tidy(app, pid="p_a"):
    return js(req(app, "POST", "/app/context/tidy", {"projectId": pid}))


def snap(app):
    return json.loads(req(app, "GET", "/app/context")[2])


def test_off_without_the_switch_and_only_for_a_project_of_theirs_past_thirty_lines(proj, monkeypatch):
    model(proj, {"groups": []})
    assert tidy(proj, "p_zz")[0] == 400 and js(req(proj, "POST", "/app/context/tidy", {"x": 1}))[0] == 400
    code, got = tidy(proj, "p_b")
    assert code == 409 and "1 lines" in got["error"]
    monkeypatch.delenv("MVP_MEMORY_TIDY")
    assert tidy(proj)[0] == 404
    assert not proj["bot"].brain_memory_tidy.sent                       # nothing was asked


def test_the_model_reads_only_that_projects_lines_and_each_repeat_becomes_a_suggestion(proj):
    prov = model(proj, {"groups": [{"keep": "l1", "same": ["l2", "l2", "l1", "l999", "nope"]},
                                   {"keep": "l33", "same": ["l34"]},
                                   {"keep": "l5", "same": ["l34"]},          # a line named twice: left out
                                   {"keep": "l6", "same": ["l33"]},          # a kept line is never removed
                                   {"keep": "l7", "same": ["l34", "l8"]}]})  # two sections: left out; l8 holds
    before = snap(proj)
    code, got = tidy(proj)
    assert code == 200 and got["lines"] == N and got["suggested"] == 3
    system, tools, messages = prov.sent[0]
    sent = json.dumps(messages)
    assert "Trip fact number 0" in sent and "other project" not in sent and "A general line" not in sent
    assert [t["name"] for t in tools] == ["tidy"]
    after = snap(proj)
    assert after["lines"] == before["lines"]                           # nothing was removed
    ids = {x["text"]: x["id"] for x in after["lines"]}
    pairs = {(s["lineId"], s["sameAs"]) for s in after["suggestions"]}
    assert pairs == {(ids["Trip fact number 1"], ids["Trip fact number 0"]),
                     (ids["Departure is 9 May"], ids["Leaves on the ninth of May"]),
                     (ids["Trip fact number 7"], ids["Trip fact number 6"])}
    assert all(s["op"] == "remove" and s["by"] == "task" for s in after["suggestions"])
    # the person's yes removes that one line; their no removes nothing
    yes = next(s for s in after["suggestions"] if s["lineId"] == ids["Departure is 9 May"])
    no = next(s for s in after["suggestions"] if s["lineId"] == ids["Trip fact number 1"])
    assert req(proj, "POST", "/app/context/changes", chg({"type": "suggestion.accept", "id": yes["id"]},
                                                         {"type": "suggestion.dismiss", "id": no["id"]}))[0] == 200
    last = snap(proj)
    texts = {x["text"] for x in last["lines"]}
    assert "Departure is 9 May" not in texts and "Leaves on the ninth of May" in texts
    assert "Trip fact number 1" in texts and len(last["suggestions"]) == 1


def test_a_suggestion_goes_when_either_of_its_lines_changes(proj):
    model(proj, {"groups": [{"keep": "l1", "same": ["l2"]}, {"keep": "l3", "same": ["l4"]},
                            {"keep": "l33", "same": ["l34"]}]})
    assert tidy(proj)[1]["suggested"] == 3
    s0 = snap(proj)
    ids = {x["text"]: x["id"] for x in s0["lines"]}
    # the kept line is edited: what it said may no longer cover the other
    assert req(proj, "POST", "/app/context/changes",
               chg({"type": "line.edit", "id": ids["Trip fact number 0"], "text": "Trip fact number zero, changed"},
                   {"type": "line.remove", "id": ids["Leaves on the ninth of May"]}))[0] == 200
    left = snap(proj)["suggestions"]
    assert [(s["lineId"], s["sameAs"]) for s in left] == [(ids["Trip fact number 3"], ids["Trip fact number 2"])]
    assert "Departure is 9 May" in {x["text"] for x in snap(proj)["lines"]}       # the repeat was not lost


def test_a_days_count_and_a_failed_request_is_not_one_of_them(proj, monkeypatch):
    monkeypatch.setenv("MVP_MEMORY_TIDY_A_DAY", "2")
    model(proj, P().ProviderError("http 500"), {"groups": []}, {"groups": []}, {"groups": []})
    assert tidy(proj)[0] == 503
    assert tidy(proj) == (200, {"lines": N, "suggested": 0, "suggestions": []})
    assert tidy(proj)[0] == 200
    code, got = tidy(proj)
    assert code == 429 and "tomorrow" in got["error"]
    assert len(proj["bot"].brain_memory_tidy.sent) == 3


def test_with_no_consent_to_the_model_nothing_is_asked(proj):
    prov = model(proj, {"groups": []})
    st = proj["bot"].store
    st.set_consent(H, "v1")
    assert tidy(proj)[0] == 403 and not prov.sent


def test_a_never_mention_line_is_not_sent(proj):
    assert req(proj, "POST", "/app/context/changes",
               chg({"type": "never.add", "entry": {"id": "nev_1", "text": "ninth of May"}}))[0] == 200
    prov = model(proj, {"groups": []})
    assert tidy(proj)[0] == 200
    assert "ninth of May" not in json.dumps(prov.sent[0][2])


def test_a_projects_chats_read_every_line_only_with_the_switch(ported, ten, monkeypatch):
    p = ported
    p["ctx"].change(H, chg(*[add(f"ctu_m{n}", f"Project fact number {n}", position=f"a{n:03d}", project="pr_trip")
                             for n in range(40)]))
    scoped(p, {"project": "pr_trip", "chain": ["pr_trip"], "memory": True}, {"name": "Trip"})
    assert sum(1 for x in p["port"].lines(H) if x.get("project")) == 30
    monkeypatch.setenv("MVP_MEMORY_TIDY", "1")
    assert sum(1 for x in p["port"].lines(H) if x.get("project")) == 40


def test_the_helper_is_on_the_list_of_small_models():
    from mvp.brain import small as SM
    SM.load()
    e = SM.get("memory_tidy")
    assert e.prompt == "memory_tidy_v1" and e.eval_set and e.fakes == ("brain_memory_tidy",)


def test_the_eval_marks_a_wrong_removal_and_a_keep_of_the_line_that_says_less(tmp_path):
    from mvp import eval_memtidy as EM
    rows = EM.load()
    assert len(rows) == 4 and all(len(r["lines"]) > 30 for r in rows)
    r = rows[0]
    g = next(g for g in r["same"] if len(g["keep"]) == 1)             # one line says more: only it may be kept
    less = next(i for i in g["lines"] if i not in g["keep"])
    assert EM.mark(r, [(f"l{g['keep'][0]}", f"l{less}")]) == {"wrong": [], "found": 1, "of": 4}
    got = EM.mark(r, [(f"l{less}", f"l{g['keep'][0]}"), ("l1", "l2")])
    assert got["found"] == 0 and len(got["wrong"]) == 2
    out, prov = EM.run(str(tmp_path / "out"), True, [], None)
    assert EM.summary(out, prov)["gate"] == "pass" and prov.n == 4
    assert json.load(open(tmp_path / "out" / "memtidy.json"))["dry"] is True


def test_a_form_that_is_no_form_suggests_nothing():
    from mvp import memorytidy as MT
    lines = [{"id": f"x{n}", "version": 1, "section": "about", "text": f"t{n}", "author": "ai", "expiresAt": None}
             for n in range(3)]
    lines[2]["expiresAt"] = "2027-01-01T00:00:00.000Z"
    _rows, refs = MT.sheet(lines)
    for bad in (None, {}, {"groups": "all"}, {"groups": [None, {"keep": 1, "same": []}, {"keep": "l1", "same": "l2"}]}):
        assert MT.check(bad, refs) == []
    # a line with an end is never the repeat of one without
    assert MT.check({"groups": [{"keep": "l1", "same": ["l3", "l2"]}]}, refs) == [("l1", "l2")]
