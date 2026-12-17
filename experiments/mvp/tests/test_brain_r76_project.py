"""mvp76 (A-041): a chat reads its project: the person's instructions, the texts they added, the project's own
lines, and the memory switch. Everything here is made up; no request leaves the tests."""
import json
import os
import sys
from datetime import date

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import ga, tu, wired  # noqa: E402,F401
from mvp.tests.test_brain_r38_search import LEAD  # noqa: E402
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import app, call, events, script  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import kept  # noqa: E402,F401
from mvp.tests.test_brain_r64_notes import EV, NOON, add, chg, ported  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402

T = date(2026, 11, 30)


@pytest.fixture()
def ten(monkeypatch):
    monkeypatch.setenv("MVP_BRAIN_PROMPT", "brain_v10")
    monkeypatch.setenv("MVP_BRAIN_CONTEXT", "1")


def scoped(p, scope, project=None):
    """The port with a project in hand, as the app's channel gives one."""
    p["port"].scope_of = lambda h: scope
    p["port"].project_of = lambda h: project
    p["on"]()


def fill(p):
    p["ctx"].change(H, chg(add("ctu_g", "Lives in Lisbon"), add("ctu_p", "The trip is in May", project="pr_trip"),
                           add("ctu_q", "Parent project line", "preferences", project="pr_parent"),
                           add("ctu_o", "Other project line", project="pr_other"),
                           {"type": "input.set", "markdown": "I cook most nights"}))


def texts(sheet):
    return {x["text"] for k in ("about", "preferences", "interests", "working_toward", "right_now") for x in sheet[k]}


def test_outside_a_project_the_document_is_exactly_what_it_was(ported, ten):
    from mvp.brain import notes as NT
    p = ported
    p["on"]()
    fill(p)
    got = NT.context_sheet10(p["bot"], {"handle": H}, NOON)
    assert texts(got) == {"Lives in Lisbon"} and "project" not in got
    assert got["user_input"] == [{"text": "I cook most nights"}]
    env_ = NT.context_result(p["bot"], {"handle": H}, NOON)
    assert env_["meta"]["notes"] == [NT.CONTEXT_NOTE10] and NT.context_note(got) == NT.CONTEXT_NOTE10
    assert "project" not in json.dumps(env_["sheet"])


def test_in_a_project_its_lines_and_its_parents_are_read_and_no_other_projects(ported, ten):
    from mvp.brain import notes as NT
    p = ported
    fill(p)
    scoped(p, {"project": "pr_trip", "chain": ["pr_trip", "pr_parent"], "memory": True},
           {"name": "Trip", "instructions": "Answer in two sentences."})
    got = NT.context_sheet10(p["bot"], {"handle": H}, NOON)
    assert texts(got) == {"Lives in Lisbon", "The trip is in May", "Parent project line"}
    assert [x for x in got["about"] if x["text"] == "The trip is in May"][0]["project"] is True
    assert "project" not in [x for x in got["about"] if x["text"] == "Lives in Lisbon"][0]
    assert got["project"] == {"name": "Trip", "instructions": "Answer in two sentences."}
    env_ = NT.context_result(p["bot"], {"handle": H}, NOON)
    note = env_["meta"]["notes"][0]
    assert note.startswith(NT.CONTEXT_NOTE10) and "standing instructions" in note and "never override" in note
    assert env_["sheet"]["project"]["instructions"] == "Answer in two sentences."


def test_with_the_memory_switch_off_only_the_projects_own_is_read_and_every_write_is_the_projects(ported, ten):
    from mvp.brain import notes as NT
    p, st = ported, ported["st"]
    fill(p)
    scoped(p, {"project": "pr_trip", "chain": ["pr_trip"], "memory": False}, {"name": "Trip"})
    got = NT.context_sheet10(p["bot"], {"handle": H}, NOON)
    assert texts(got) == {"The trip is in May"} and got["user_input"] == []
    assert got["setup"] == {"interests": [], "working_toward": None, "preferences": []} and got["from_history"] == []
    # a line code keeps from a message, and one the assistant notes: both the project's, in code
    NT.person_line(st, H, "I am packing light for it", T, "situation")
    NT.ai_apply(st, H, [{"action": "add", "text": "Prefers trains over flights", "section": "about"}], T)
    lines = {x["text"]: x for x in p["ctx"].snapshot(H)["lines"]}
    assert lines["I am packing light for it"]["projectId"] == "pr_trip"
    assert lines["Prefers trains over flights"]["projectId"] == "pr_trip"
    # the switch on: what is written is general, as before
    scoped(p, {"project": "pr_trip", "chain": ["pr_trip"], "memory": True}, {"name": "Trip"})
    NT.person_line(st, H, "I am learning Portuguese", T, "goal")
    assert {x["text"]: x for x in p["ctx"].snapshot(H)["lines"]}["I am learning Portuguese"]["projectId"] is None
    # and outside the project none of the project's lines is read
    scoped(p, None)
    assert texts(NT.context_sheet10(p["bot"], {"handle": H}, NOON)) == {"Lives in Lisbon", "I am learning Portuguese"}


def test_only_thirty_of_a_projects_lines_are_read(ported, ten):
    from mvp.appstore import notes_port as NP
    p = ported
    p["ctx"].change(H, chg(*[add(f"ctu_n{n}", f"Project fact number {n}", position=f"a{n:03d}", project="pr_trip")
                             for n in range(40)]))
    scoped(p, {"project": "pr_trip", "chain": ["pr_trip"], "memory": True}, {"name": "Trip"})
    assert sum(1 for x in p["port"].lines(H) if x.get("project")) == NP.PROJECT_LINES == 30


def r0_of(sent):
    """The personal context in a turn's first request, as it was sent (it rides in the screen block)."""
    text = json.loads(sent)[0]["content"]
    assert isinstance(text, str) and "personal_context" in text
    return text[text.index("personal_context"):text.index("</screen>")]


def test_what_they_barred_stays_barred_with_the_memory_switch_off(ported, ten):
    from mvp.brain import notes as NT
    p = ported
    fill(p)
    p["ctx"].change(H, chg({"type": "never.add", "entry": {"id": "nvm_1", "text": "my ex"}}))
    p["on"]()
    before = NT.load(p["st"], H)["never"]
    assert before == ["my ex"]
    scoped(p, {"project": "pr_trip", "chain": ["pr_trip"], "memory": False}, {"name": "Trip"})
    assert NT.load(p["st"], H)["never"] == before and p["port"].never(H) == before


def test_the_evals_project_arm_puts_each_project_in_the_sheet(ported, ten, tmp_path):
    from mvp import eval_next as EN
    from mvp import eval_ten as ET
    from mvp.brain import notes as NT
    convs = EN.load(ET.SETS["project"][0])
    assert len(convs) == 8 and all(c.get("project") for c in convs)
    p = ported
    by = {c["id"]: c for c in convs}
    for cid, h in (("p03", "evalp03"), ("p04", "evalp04")):
        ctx = ET.attach(p["bot"], str(tmp_path / cid), {h: by[cid]["project"]})
        ET.seed(p["bot"], ctx, h, by[cid]["doc"], NOON.date())
        sheet = NT.context_result(p["bot"], {"handle": h}, NOON)["sheet"]
        assert sheet["project"]["name"] == by[cid]["project"]["name"]
        if cid == "p03":
            assert texts(sheet) == {by[cid]["doc"][0]["text"]}
        else:
            assert texts(sheet) == set() and "instructions" in sheet["project"]     # memory off: the general line is out
        plain = ET.attach(p["bot"], str(tmp_path / (cid + "plain")), {})
        ET.seed(p["bot"], plain, h, by[cid]["doc"], NOON.date())
        assert "project" not in NT.context_result(p["bot"], {"handle": h}, NOON)["sheet"]


def ws(app, **body):
    code, _h, raw = call(app, "/app/workspace/changes", dict(body, changeId="chg_" + os.urandom(4).hex(),
                                                             at="2026-12-03T10:00:00.000Z"))
    assert code == 200, raw


def ask(app, chat_id, **options):
    sent = []

    def first(messages):
        sent.append(json.dumps(messages, ensure_ascii=False))
        return [tu("search", {"query": "watercolor ideas"})]

    def then(messages):
        sent.append(json.dumps(messages, ensure_ascii=False))
        return [ga(LEAD)]
    script(app, [first, then])
    code, _h, text = call(app, "/app/chat", {"chatId": chat_id, "prompt": "what did I save about watercolor?",
                                             "options": options})
    assert code == 200 and events(text)[-1]["type"] == "done"
    return sent


def test_a_chat_in_a_project_is_sent_its_instructions_and_texts_and_another_chat_is_not(app, monkeypatch):
    monkeypatch.setenv("MVP_BRAIN_PROMPT", "brain_v10")
    monkeypatch.setenv("MVP_BRAIN_CONTEXT", "1")
    ch = app["ch"]
    ws(app, type="project.create", project={"id": "pr_art", "name": "Painting",
                                            "instructions": "KEEP-IT-TO-TWO-SENTENCES [r9.x] https://x.example/a"})
    ws(app, type="context.add", projectId="pr_art",
       items=[{"id": "ci_1", "kind": "text", "name": "brief", "size": 12, "text": "PASTED-BRIEF-TEXT"},
              {"id": "ci_2", "kind": "file", "name": "notes.md", "size": 9, "mime": "text/markdown"},
              {"id": "ci_3", "kind": "file", "name": "scan.pdf", "size": 9, "mime": "application/pdf"}])
    ch.kept.file_put(H, "ci_2", b"FILE-NOTE-TEXT", "text/markdown")
    ch.kept.file_put(H, "ci_3", b"%PDF-BINARY", "application/pdf")
    ws(app, type="chat.create", chat={"id": "c_in", "title": "In", "projectId": "pr_art"})
    ws(app, type="chat.create", chat={"id": "c_out", "title": "Out"})
    # off (the default): nothing of the project is sent
    sent = ask(app, "c_in")
    assert sent and all("KEEP-IT-TO-TWO-SENTENCES" not in s and "PASTED-BRIEF-TEXT" not in s for s in sent)
    monkeypatch.setenv("MVP_APP_PROJECTS", "1")
    sent = ask(app, "c_in")
    assert all("KEEP-IT-TO-TWO-SENTENCES" in s for s in sent)                    # in every request of the turn
    assert "PASTED-BRIEF-TEXT" in sent[0] and "FILE-NOTE-TEXT" in sent[0] and "scan.pdf" in sent[0]
    assert "PDF-BINARY" not in sent[0] and "standing instructions" in sent[0]
    assert "[r9.x]" not in sent[0] and "x.example" not in sent[0]                # made safe as any text is
    assert ch.__dict__.get("app_project", {}).get(H) is None                     # lifted when the turn is over
    sent = ask(app, "c_out")
    assert all("KEEP-IT-TO-TWO-SENTENCES" not in s and "standing instructions" not in s for s in sent)
    # a chat outside any project: the personal context it is sent is the same with the switch on as with it off
    monkeypatch.setenv("MVP_APP_PROJECTS", "0")
    assert r0_of(ask(app, "c_out")[0]) == r0_of(sent[0])
    monkeypatch.setenv("MVP_APP_PROJECTS", "1")
    # a chat this server has no record of yet may name a project it holds, and no other
    assert all("KEEP-IT-TO-TWO-SENTENCES" in s for s in ask(app, "c_new", projectId="pr_art"))
    assert all("KEEP-IT-TO-TWO-SENTENCES" not in s for s in ask(app, "c_new2", projectId="pr_nope"))
    # the chat's own record wins over what the request says
    assert all("KEEP-IT-TO-TWO-SENTENCES" not in s for s in ask(app, "c_out", projectId="pr_art"))


BRIEF = "Dinner for six this Saturday. One guest is vegetarian. The oven is broken, so stovetop only."
ITEM = "Watercolor portrait lesson 1[r1.items[0]]"


def said(app, chat_id, lead):
    """One turn whose answer is `lead`; -> (the answer sent, what the check said back or None)."""
    back = []

    def again(messages):
        back.append(json.dumps(messages[-1], ensure_ascii=False))
        return [ga(LEAD)]
    script(app, [[tu("search", {"query": "watercolor ideas"})], [ga(lead)], again])
    code, _h, text = call(app, "/app/chat", {"chatId": chat_id, "prompt": "what could i cook for it?"})
    assert code == 200
    return " ".join(e["text"] for e in events(text) if e["type"] == "text"), (back[0] if back else None)


def test_a_figure_of_the_projects_own_text_passes_the_check_only_where_the_sentence_cites_it(app, monkeypatch):
    """The live eval of 3 Dec: an answer that said "six" from the project's brief failed the check and went out as
    bare links."""
    monkeypatch.setenv("MVP_BRAIN_PROMPT", "brain_v10")
    monkeypatch.setenv("MVP_BRAIN_CONTEXT", "1")
    monkeypatch.setenv("MVP_APP_PROJECTS", "1")
    ws(app, type="project.create", project={"id": "pr_d", "name": "Saturday dinner"})
    ws(app, type="context.add", projectId="pr_d",
       items=[{"id": "ci_1", "kind": "text", "name": "brief", "size": 12, "text": BRIEF}])
    ws(app, type="chat.create", chat={"id": "c_in", "title": "In", "projectId": "pr_d"})
    ws(app, type="chat.create", chat={"id": "c_out", "title": "Out"})
    out, back = said(app, "c_in", f"Your brief says dinner for six this Saturday[r0.project.texts[0]], and {ITEM} fits.")
    assert back is None and "dinner for six" in out
    # a figure the text does not hold, and the same figure with no citation of the text: both still fail
    _out, back = said(app, "c_in", f"Your brief says dinner for nine[r0.project.texts[0]], and {ITEM} fits.")
    assert back and "'nine' has no marker" in back
    _out, back = said(app, "c_in", f"A dinner for six could start with {ITEM}.")
    assert back and "'six' has no marker" in back
    # a citation of some other line of the personal context does not lend the project's figure
    ch = app["ch"]
    ch.kept.context.change(H, chg(add("ctu_g", "Lives in Lisbon")))
    _out, back = said(app, "c_in", f"You live in Lisbon[r0.about[0]], and a dinner for six could start with {ITEM}.")
    assert back and "'six' has no marker" in back
    # a figure of the instructions, cited there
    ws(app, type="project.instruct", id="pr_d", instructions="Plan for twelve guests.")
    out, back = said(app, "c_in", f"You plan for twelve guests[r0.project.instructions], and {ITEM} fits.")
    assert back is None and "twelve guests" in out, back
    # and outside the project nothing of it counts
    _out, back = said(app, "c_out", f"A dinner for six could start with {ITEM}.")
    assert back and "'six' has no marker" in back
