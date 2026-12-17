"""mvp75: what changed, as server-sent events, for the app's stores that listen. Everything here is made up."""
import json
import os
import sys
import threading
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import ORIGIN, app, call  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402


class Listen:
    """One open stream: its `data:` events as they come."""
    def __init__(self, app, path):
        sys.modules["mvp.channels.app"].EVENTS_POLL_S = 0.05
        req = urllib.request.Request(app["base"] + path)
        req.add_header("Origin", ORIGIN)
        self.res = urllib.request.urlopen(req, timeout=30)
        self.got, self.open = [], True

        def read():
            try:
                for line in self.res:
                    if line.startswith(b"data: "):
                        self.got.append(json.loads(line[6:]))
            except Exception:  # noqa: BLE001
                pass
            self.open = False
        threading.Thread(target=read, daemon=True).start()

    def wait(self, n, seconds=10):
        end = time.monotonic() + seconds
        while len(self.got) < n and time.monotonic() < end:
            time.sleep(0.02)
        return self.got

    def close(self):
        self.res.close()


def change(app, **body):
    return call(app, "/app/workspace/changes", dict(body, changeId="chg_" + os.urandom(4).hex(),
                                                    at="2026-12-03T10:00:00.000Z"))


def test_the_workspace_stream_sends_the_snapshot_now_and_after_each_change(app):
    s = Listen(app, "/app/workspace/events")
    try:
        assert s.res.headers["Content-Type"] == "text/event-stream"
        assert s.wait(1)[0]["chats"] == []                                            # as it is now
        assert change(app, type="chat.create", chat={"id": "c1", "title": "First"})[0] == 200
        assert [c["id"] for c in s.wait(2)[1]["chats"]] == ["c1"]
        time.sleep(0.3)
        assert len(s.got) == 2                                                        # nothing changed: nothing sent
    finally:
        s.close()


def test_the_rules_stream_names_a_rule_that_changed_and_one_that_went(app):
    ch = app["ch"]
    rules = [{"id": "r1", "title": "One"}]
    ch.rules.list = lambda person: [dict(r) for r in rules]
    s = Listen(app, "/app/rules/events")
    try:
        time.sleep(0.2)
        assert s.got == []                                                            # no first event: the page has read
        rules[0]["title"] = "Renamed"
        rules.append({"id": "r2", "title": "Two"})
        got = s.wait(2)
        assert {(e["type"], e["rule"]["id"], e["rule"]["title"]) for e in got} == {("rule", "r1", "Renamed"),
                                                                                    ("rule", "r2", "Two")}
        del rules[0]
        assert s.wait(3)[2] == {"type": "rule.removed", "id": "r1"}
    finally:
        s.close()


def test_the_plugins_stream_tells_an_imports_stage_as_it_moves(app):
    from mvp import importjob as IJ
    bot = app["bot"]
    s = Listen(app, "/app/plugins/events")
    try:
        time.sleep(0.2)
        assert s.got == []
        bot.store.x("INSERT INTO imports(handle, at, status, sources) VALUES(?,?,?,?)",
                    (H, "2026-12-03T10:00:00+00:00", "running", json.dumps({"youtube": 3})))
        imp = bot.store.imports_of(H, 1)[0]["id"]
        job = IJ.Job(bot.store, imp, H)
        job.plan(["read", "themes"])
        job.begin("read", total=10)
        A = sys.modules["mvp.channels.app"]
        assert any(k.startswith("i:") for k in A._plugins_state(app["ch"], bot.store.person(H)))
        got = s.wait(1)
        kinds = {e["type"] for e in got}
        assert "import" in kinds and kinds <= {"import", "plugin", "connection"}
        one = next(e["import"] for e in got if e["type"] == "import")
        assert one["id"] == f"i{imp}" and any(st["id"] == "read" for st in one["stages"])
        for e in got:
            if e["type"] == "plugin":
                assert e["plugin"]["id"] in ("youtube", "instagram")
    finally:
        s.close()


def test_the_history_stream_tells_a_session_the_app_measured_and_a_rebuild(app, tmp_path):
    from mvp import sessions as SES
    bot = app["bot"]
    s = Listen(app, "/app/history/events")
    try:
        time.sleep(0.2)
        rec = {"id": "s1", "startedAt": "2026-12-03T10:00:00.000Z", "items": [], "duration": {"minutes": 3}}
        code, _h, raw = call(app, "/app/history/sessions/s1", rec, method="PUT")
        assert code == 200, raw
        got = s.wait(1)
        assert got[0]["type"] == "session" and got[0]["session"]["id"] == "s1" and got[0]["session"]["source"] == "app"
        lib = bot.store.person(H)["library"]
        os.makedirs(SES.folder(lib), exist_ok=True)
        open(os.path.join(SES.folder(lib), "meta.json"), "w").write("{}")
        assert s.wait(2)[1] == {"type": "resync"}
    finally:
        s.close()


def test_only_so_many_streams_are_held_and_another_origin_gets_none(app):
    A = sys.modules["mvp.channels.app"]
    assert call(app, "/app/workspace/events", origin="https://elsewhere.example")[0] == 403
    app["ch"].app_streams = A.EVENTS_MOST
    assert call(app, "/app/rules/events")[0] == 503
    app["ch"].app_streams = 0
    assert "events" in json.loads(call(app, "/app/status")[2])["serves"]
