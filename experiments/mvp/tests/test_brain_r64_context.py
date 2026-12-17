"""mvp64: the personal context as the app defines it. The port (mvp/appstore/context.py) against the app's own code
(fixtures/context_golden.json, made by fixtures/make_context_golden.mjs from the app branch)."""
import json
import os
import socket
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.appstore import context as CX  # noqa: E402
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import ORIGIN, app, call  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import kept  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402

GOLD = json.load(open(os.path.join(os.path.dirname(__file__), "fixtures", "context_golden.json"), encoding="utf-8"))


def counted():
    n = [0]

    def make(prefix):
        n[0] += 1
        return f"{prefix}_n{n[0]}"
    return make


def test_the_empty_context_is_the_apps():
    assert CX.empty() == GOLD["empty"]


def test_each_of_the_persons_changes_does_what_the_app_does():
    snap = GOLD["empty"]
    for step in GOLD["person"]:
        if "error" in step:
            with pytest.raises(CX.ChangeError) as e:
                CX.apply_change(snap, step["change"])
            assert str(e.value) == step["error"], step["change"]
            continue
        snap, history = CX.apply_change(snap, step["change"])
        assert snap == step["snapshot"], step["change"]
        assert history == step["history"], step["change"]


def test_the_ais_proposals_are_kept_suggested_or_dropped_as_the_app_does():
    snap = [s for s in GOLD["person"] if "snapshot" in s][-1]["snapshot"]
    make = counted()
    for r in GOLD["ai"]:
        snap, outcomes, history = CX.apply_proposals(snap, r["proposals"], r["by"], r["at"], r.get("promptVersion"),
                                                     r.get("aiRunId"), make)
        assert outcomes == r["outcomes"]
        assert snap == r["snapshot"] and history == r["history"]
    assert [o["result"] for o in GOLD["ai"][1]["outcomes"]].count("suggested") == 4   # the fixture does try them
    for a in GOLD["answers"]:
        snap, history = CX.apply_change(snap, a["change"])
        assert snap == a["snapshot"] and history == a["history"]
    assert [x["id"] for x in CX.covered_lines(snap, {"id": "z", "text": "design", "createdAt": ""})] == GOLD["covered"]
    start = [s for s in GOLD["person"] if "snapshot" in s][-1]["snapshot"]
    assert CX.changes_to_match(snap, start) == GOLD["match"]
    back, _ = CX.apply_change(snap, {"at": "2026-12-09T00:00:00.000Z", "changes": GOLD["match"]})
    assert {x["id"] for x in back["lines"]} == {x["id"] for x in start["lines"]}


def test_never_mention_words_positions_history_and_reading_match_the_app():
    entries = [{"id": "n", "text": "berries"}, {"id": "m", "text": "Glasses party"}, {"id": "o", "text": "!!"},
               {"id": "p", "text": "Café"}]
    for f in GOLD["flagged"]:
        assert [e["id"] for e in CX.flag_never(f["text"], entries)] == f["ids"], f["text"]
    last, made = None, []
    for k in range(4000):
        last = CX.position_after(last)
        if k < 70 or k % 97 == 0:
            made.append(last)
    assert made == GOLD["positions"] and made == sorted(made)
    for before, after in GOLD["after"]:
        got = CX.position_after(before)
        assert got > before and (after is None or got == after), before
    for p in GOLD["pruned"]:
        got = CX.prune_history(GOLD["hist"], {"history": p["history"]}, GOLD["now"])
        assert [e["id"] for e in got] == p["ids"], p["history"]
    raw = {"lines": [{"id": 1}, GOLD["answers"][-1]["snapshot"]["lines"][0], "x"],
           "userInput": {"markdown": 5, "version": "2"},
           "neverMention": [{"id": "a"}, {"id": "n", "text": "berries", "createdAt": "2026-12-01T10:00:00.000Z"}],
           "suggestions": [{"id": "s", "lineId": "l", "op": "update", "at": "2026-12-02T10:00:01.000Z", "by": "x",
                            "text": 4}, {"id": "t", "lineId": "l", "op": "add", "at": "2026-12-02T10:00:01.000Z"}],
           "settings": {"history": {"on": "yes"}}, "seenAt": 5}
    assert CX.to_snapshot(raw) == GOLD["read"]
    assert CX.iso_of(GOLD["now"]) == "2026-12-09T12:00:00.000Z"


# ---------------------------------------------------------------- kept, as the app's own store keeps it
P = "+15550001111"
DAY = 86_400
EV = [{"kind": "chat", "id": "chat_1"}]
_n = [0]


def chg(*parts, at="2026-12-02T10:00:00.000Z"):
    _n[0] += 1
    return {"changeId": f"change_c{_n[0]}", "at": at, "changes": list(parts)}


def add(lid, text, section="about", position="a0", project=None):
    return {"type": "line.add", "line": {"id": lid, "section": section, "text": text, "position": position,
                                         "projectId": project}}


@pytest.fixture()
def ctx(kept):
    clock = [1_796_205_600.0]            # 2026-12-02T10:00:00Z
    c = kept["sv"].context
    c.clock = lambda: clock[0]
    return c, clock, kept


def test_a_change_is_kept_whole_or_not_at_all_and_one_sent_twice_is_made_once(ctx):
    from mvp.appstore.context_store import Refused
    c, _clock, _k = ctx
    assert c.snapshot(P) == CX.empty()
    one = chg(add("ctu_a", "Lives in Lisbon"), add("ctu_b", "Learning watercolor", "interests"))
    after = c.change(P, one)
    assert [x["text"] for x in after["lines"]] == ["Lives in Lisbon", "Learning watercolor"]
    assert c.change(P, dict(one, changes=[add("ctu_z", "Never added")])) == after        # the same id again
    with pytest.raises(Refused) as e:
        c.change(P, chg(add("ctu_c", "Kept?"), {"type": "line.edit", "id": "gone", "text": "x", "newId": "ctu_y"}))
    assert e.value.reason == "That line is no longer there." and c.snapshot(P) == after
    for bad in (None, {"changeId": "../x", "at": "2026-12-02T10:00:00Z", "changes": []},
                {"changeId": "c1", "at": "soon", "changes": []}, {"changeId": "c1", "at": "2026-12-02T10:00:00Z"},
                chg(add("../../etc", "x")), chg(add("ctu_q", "x", position="")),
                chg({"type": "line.restore", "line": {"id": "ctu_r", "author": "person", "section": "about",
                                                      "text": "x" * 301, "position": "a0", "createdAt": "2026",
                                                      "updatedAt": "2026"}}),
                chg({"type": "nope"})):
        with pytest.raises(Refused):
            c.change(P, bad)
    assert c.snapshot(P) == after and c.snapshot("+15550002222") == CX.empty()       # and each person has their own
    assert [e["after"] for e in c.history(P)["entries"]] == ["Learning watercolor", "Lives in Lisbon"]   # newest first


def test_the_ais_lines_come_as_proposals_and_a_never_mention_entry_takes_out_what_it_covers(ctx):
    c, _clock, _k = ctx
    c.change(P, chg(add("ctu_a", "Lives in Lisbon")))
    snap, out = c.propose(P, [
        {"op": "add", "section": "interests", "text": "Into bouldering", "provenance": "inferred", "evidence": EV},
        {"op": "add", "section": "interests", "text": "No evidence", "provenance": "stated", "evidence": []},
        {"op": "update", "lineId": "ctu_a", "baseVersion": 1, "text": "Lives in Porto", "evidence": EV}])
    assert [o["result"] for o in out] == ["kept", "dropped", "suggested"]
    assert [x["text"] for x in snap["lines"]] == ["Lives in Lisbon", "Into bouldering"]      # their line is untouched
    assert [(s["lineId"], s["text"]) for s in snap["suggestions"]] == [("ctu_a", "Lives in Porto")]
    after = c.change(P, chg({"type": "never.add", "entry": {"id": "nvm_1", "text": "bouldering"}}))
    assert [x["text"] for x in after["lines"]] == ["Lives in Lisbon"]
    hist = c.history(P)["entries"]
    assert [(e["op"], e["by"]) for e in hist[:3]] == [("remove", "task"), ("never.add", "person"), ("add", "chat")]
    _snap, out = c.propose(P, [{"op": "add", "section": "interests", "text": "Bouldering again",
                                "provenance": "stated", "evidence": EV}])
    assert out[0]["reason"] == "Covered by a never-mention entry."
    after = c.change(P, chg({"type": "suggestion.accept", "id": snap["suggestions"][0]["id"]}))
    assert after["lines"][0]["text"] == "Lives in Porto" and after["lines"][0]["author"] == "person"


def test_history_follows_their_settings_and_a_backup_is_taken_each_day_and_before_a_restore(ctx):
    from mvp.appstore.context_store import Refused
    c, clock, _k = ctx
    c.change(P, chg(add("ctu_a", "Day one")))
    assert len(c.backups(P)) == 1 and c.backups(P)[0]["lines"] == 1 and "snapshot" not in c.backups(P)[0]
    c.change(P, chg(add("ctu_b", "Still day one", position="a1")))
    assert len(c.backups(P)) == 1                                      # one a day
    clock[0] += DAY + 60
    c.change(P, chg(add("ctu_c", "Day two", position="a2"), at="2026-12-03T10:01:00.000Z"))
    backs = c.backups(P)
    assert [b["lines"] for b in backs] == [3, 1] and backs[0]["at"] > backs[1]["at"]          # newest first
    got = c.restore(P, backs[1]["id"])
    assert [x["text"] for x in got["lines"]] == ["Day one"]
    assert [b.get("label") for b in c.backups(P)] == ["Before restoring", None, None]
    assert [(e["op"], e.get("before")) for e in c.history(P)["entries"][:2]] == [("remove", "Day two"),
                                                                              ("remove", "Still day one")]
    with pytest.raises(Refused) as e:
        c.restore(P, "bak_nope")
    assert e.value.status == 404
    # pages of the history, then their settings: fewer entries, then none and what was kept erased
    page = c.history(P, limit=2)
    assert len(page["entries"]) == 2 and c.history(P, 2, page["next"])["entries"][0]["after"] == "Day two"
    c.change(P, chg({"type": "settings.set", "settings": {"history": {"on": True, "keepDays": 365, "maxEntries": 2},
                                                         "backups": {"keepDays": 1}}}))
    assert len(c.history(P)["entries"]) == 2
    c.change(P, chg({"type": "settings.set", "settings": {"history": {"on": False}, "backups": {"keepDays": 0}}},
                    {"type": "history.clear"}))
    c.change(P, chg(add("ctu_d", "Not recorded", position="a5")))
    assert c.history(P)["entries"] == [] and c.backups(P) == []
    # the person's delete takes all of it
    _k["sv"].forget(P)
    assert c.snapshot(P)["lines"] == [] and c.history(P)["entries"] == []


def test_what_was_kept_the_older_way_starts_the_apps_context_once(ctx):
    c, _clock, _k = ctx
    asked = []

    def seed(person):
        asked.append(person)
        return dict(CX.empty(), lines=[{"id": "ctx_old", "author": "ai", "section": "about", "text": "From before",
                                         "position": "a0", "createdAt": "2026-11-30T00:00:00.000Z",
                                         "updatedAt": "2026-11-30T00:00:00.000Z"}])
    c.seed = seed
    assert [x["text"] for x in c.snapshot(P)["lines"]] == ["From before"]
    c.change(P, chg({"type": "line.remove", "id": "ctx_old"}))
    assert c.snapshot(P)["lines"] == [] and asked == [P]              # read once: a removed line does not come back


# ---------------------------------------------------------------- the endpoints the app calls
def test_the_app_reads_and_changes_the_context_at_its_own_addresses(app):
    code, _h, text = call(app, "/app/context")
    assert code == 200 and json.loads(text)["lines"] == []
    assert call(app, "/app/context", origin="https://elsewhere.example")[0] == 403
    code, _h, text = call(app, "/app/context/changes", chg(add("ctu_a", "Lives in Lisbon")))
    assert code == 200 and [x["text"] for x in json.loads(text)["lines"]] == ["Lives in Lisbon"]
    code, _h, text = call(app, "/app/context/changes", chg({"type": "line.edit", "id": "gone", "text": "x",
                                                            "newId": "ctu_y"}))
    assert code == 400 and json.loads(text) == {"error": "That line is no longer there."}
    code, _h, text = call(app, "/app/context/history?limit=40")
    assert code == 200 and [e["op"] for e in json.loads(text)["entries"]] == ["add"]
    code, _h, text = call(app, "/app/context/backups")
    backs = json.loads(text)["backups"]
    assert code == 200 and len(backs) == 1
    code, _h, text = call(app, f"/app/context/backups/{backs[0]['id']}/restore", method="POST", ctype=None)
    assert code == 200 and "lines" in json.loads(text)
    assert call(app, "/app/context/backups/nope/restore", method="POST", ctype=None)[0] == 404
    assert "personal-context" in json.loads(call(app, "/app/status")[2])["serves"]


def test_a_page_that_listens_is_sent_the_context_when_it_changes(app):
    s = socket.create_connection(("127.0.0.1", app["ch"].port), timeout=20)
    s.sendall(f"GET /app/context/events HTTP/1.1\r\nHost: 127.0.0.1:{app['ch'].port}\r\nOrigin: {ORIGIN}\r\n"
              f"Accept: text/event-stream\r\n\r\n".encode())
    def event(buf):
        """The next data event of the stream -> (its snapshot, what was read past it)."""
        while b"data: " not in buf or b"\n\n" not in buf[buf.index(b"data: "):]:
            buf += s.recv(65536)
        body, _, rest = buf[buf.index(b"data: ") + 6:].partition(b"\n\n")
        return json.loads(body), rest
    head = b""
    while b": listening" not in head:
        head += s.recv(4096)
    assert b"text/event-stream" in head and ORIGIN.encode() in head
    first, rest = event(head[head.index(b": listening"):])
    assert first["lines"] == []                    # the context as it is, so nothing before the stream is missed
    app["ch"].kept.context.propose(H, [{"op": "add", "section": "about", "text": "Written by a chat",
                                        "provenance": "stated", "evidence": EV}])
    snap, _rest = event(rest)
    assert [x["text"] for x in snap["lines"]] == ["Written by a chat"]
    s.close()
