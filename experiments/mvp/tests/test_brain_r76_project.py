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
    # a chat this server has no record of yet may name a project it holds, and no other
    assert all("KEEP-IT-TO-TWO-SENTENCES" in s for s in ask(app, "c_new", projectId="pr_art"))
    assert all("KEEP-IT-TO-TWO-SENTENCES" not in s for s in ask(app, "c_new2", projectId="pr_nope"))
    # the chat's own record wins over what the request says
    assert all("KEEP-IT-TO-TWO-SENTENCES" not in s for s in ask(app, "c_out", projectId="pr_art"))
