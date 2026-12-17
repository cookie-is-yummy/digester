"""mvp115 (A-063): the backend as a desktop shell starts it. One profile folder, a port the system gives,
a secret for the one start, the app's routes and nothing else, and an end when the shell's pipe closes.
Everything here is made up."""
import json
import os
import subprocess
import sys
import threading
import urllib.error
import urllib.request

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import LEAD, ORIGIN, backend, events, ga, tu  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402,F401

EXP = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SECRET = "s" * 40
DESK = "digest://app"


def get(base, path, secret=SECRET, origin=DESK, method="GET", body=None):
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(base + path, data=data, method=method)
    if origin:
        r.add_header("Origin", origin)
    if secret:
        r.add_header("X-Digestr-Launch", secret)
    if data is not None:
        r.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(r, timeout=60) as got:
            return got.status, got.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()


# ---------------------------------------------------------------- the channel, in this process
@pytest.fixture()
def desk(smart, monkeypatch):
    from mvp.channels.desktop import DesktopChannel
    from mvp.runtime import Runtime
    monkeypatch.setenv("MVP_APP_API", "1")
    monkeypatch.setenv("MVP_APP_HANDLE", H)
    monkeypatch.setenv("MVP_APP_ORIGINS", DESK)
    monkeypatch.setenv("MVP_DESKTOP", "1")
    bot = smart["bot"]
    backend(smart)
    ch = DesktopChannel(SECRET, port=0)
    ch.attach(bot)
    bot.channel = ch
    ch.ready = True
    rt = Runtime(bot, ch, workers=0, join_seconds=0)
    stop = threading.Event()

    def loop():
        while not stop.is_set():
            rt.step()
            stop.wait(0.02)
    t = threading.Thread(target=loop, daemon=True)
    t.start()
    yield {"bot": bot, "ch": ch, "base": f"http://127.0.0.1:{ch.port}"}
    stop.set()
    t.join(2)
    ch.close()


def test_every_request_needs_the_launch_secret(desk):
    assert get(desk["base"], "/app/status")[0] == 200
    for bad in (None, "", "s" * 39, "x" * 40):
        code, said = get(desk["base"], "/app/status", secret=bad)
        assert code == 401 and json.loads(said) == {"error": "not allowed"}
    # the same answer for a path that does not exist: a caller without the secret cannot map the routes
    assert get(desk["base"], "/nothing", secret=None) == get(desk["base"], "/app/status", secret=None)
    assert get(desk["base"], "/app/chat", secret=None, method="POST", body={"prompt": "hi"})[0] == 401
    assert get(desk["base"], "/app/settings", secret=None, method="PATCH", body={"linksOnly": True})[0] == 401


def test_nothing_outside_the_apps_routes_is_answered(desk):
    for path in ("/", "/state", "/vm", "/control", "/index.html", "/apparent"):
        assert get(desk["base"], path)[0] == 404, path
    assert get(desk["base"], "/control", method="POST", body={"advance_minutes": 60})[0] == 404
    assert desk["ch"].offset.total_seconds() == 0            # the clock cannot be moved from here
    assert abs((desk["ch"].clock() - __import__("datetime").datetime.now(__import__("datetime").timezone.utc))
               .total_seconds()) < 5


def test_the_origin_check_still_holds_behind_the_secret(desk):
    assert get(desk["base"], "/app/status", origin=ORIGIN)[0] == 403      # the browser's dev page is not the app
    assert get(desk["base"], "/app/status", origin=None)[0] == 403
    assert get(desk["base"], "/app/status", origin=DESK)[0] == 200


def test_a_chat_streams_through_it_as_through_the_browsers_channel(desk):
    from mvp.brain import provider as P
    desk["bot"].brain_provider = P.FakeProvider([[tu("search", {"query": "watercolor ideas"})], [ga(LEAD)]])
    code, text = get(desk["base"], "/app/chat", method="POST",
                     body={"chatId": None, "prompt": "what did I save about watercolor?", "history": [],
                           "options": {"projectId": None, "model": "x", "permission": "ask"}})
    kinds = [e["type"] for e in events(text)]
    assert code == 200 and "text" in kinds and kinds[-1] == "done"


def test_the_secret_must_be_long_and_the_address_this_computers_own():
    from mvp.channels.desktop import DesktopChannel
    with pytest.raises(ValueError):
        DesktopChannel("short", serve=False)
    with pytest.raises(ValueError):
        DesktopChannel(SECRET, host="0.0.0.0", serve=False)


# ---------------------------------------------------------------- the profile folder
def test_a_profile_fixes_every_folder_and_takes_nothing_from_a_founders_terminal(tmp_path):
    from mvp import desktop as D
    e = {"MVP_CONSENT_ASSUMED": "1", "MVP_OPERATOR": "someone", "MVP_PAGE_HOSTS": "*", "MVP_LIBRARY_ROOT": "/elsewhere",
         "MVP_KEEP_FAILED_EXPORTS": "1", "MVP_TASKS": "0", "MVP_BOARD_AGENTS": "1", "MVP_APP_PROJECTS": "1",
         "MVP_BRAIN_SCOPE": "1", "MVP_BRAIN_PROMPT": "brain_v12", "MVP_BRAIN_PEOPLE": "*", "MVP_HOME": "/elsewhere",
         "MVP_TOTAL_CAP_USD": "999", "PATH": "/bin"}
    root, first = D.bind_profile(str(tmp_path / "a profile"), environ=e)
    assert first and root == str(tmp_path / "a profile")
    assert {e[k] for k, _ in D.FOLDERS} == {os.path.join(root, sub) for _, sub in D.FOLDERS}
    assert e["MVP_LIBRARY_ROOT"] == os.path.join(root, "state", "libraries")
    assert all(k not in e for k in ("MVP_CONSENT_ASSUMED", "MVP_OPERATOR", "MVP_PAGE_HOSTS", "MVP_KEEP_FAILED_EXPORTS"))
    assert e["MVP_DESKTOP"] == "1" and e["MVP_APP_HANDLE"] == "local" and e["MVP_APP_ORIGINS"] == "digest://app"
    assert e["MVP_TASKS"] == "0" and e["MVP_WEB_OFFER"] == "1"       # the shell may turn a part off; the rest default
    # nothing else named MVP_* comes through from the shell's environment, whatever a founder's terminal had set
    assert not {"MVP_BOARD_AGENTS", "MVP_APP_PROJECTS", "MVP_BRAIN_SCOPE", "MVP_BRAIN_PROMPT", "MVP_TOTAL_CAP_USD"} & set(e)
    # a desktop start has its own limits: an import can be tried again the same day (the person's own keys pay)
    assert e["MVP_IMPORTS_PER_DAY"] == "20" and e["MVP_CLAUDE_CAP_USD"] == "25" and "MVP_IMPORT_CAP_USD" not in e
    assert e["MVP_BRAIN_PEOPLE"] == "local" and e["MVP_HOME"] == os.path.join(root, "state") and e["PATH"] == "/bin"
    assert oct(os.stat(os.path.join(root, "state")).st_mode & 0o777) == "0o700"


def test_a_folder_that_holds_something_else_or_a_profile_that_lost_its_database_is_refused(tmp_path):
    from mvp import desktop as D
    other = tmp_path / "other"
    other.mkdir()
    (other / "notes.txt").write_text("x")
    with pytest.raises(D.Refused) as e:
        D.bind_profile(str(other), environ={})
    assert e.value.code == "profile_unknown"
    lost = tmp_path / "lost"
    lost.mkdir()
    (lost / "profile.json").write_text(json.dumps({"version": 1, "handle": "local"}))
    with pytest.raises(D.Refused) as e:
        D.bind_profile(str(lost), environ={})
    assert e.value.code == "profile_damaged" and not (lost / "state").exists()      # nothing was made in its place
    (lost / "profile.json").write_text("{not json")
    with pytest.raises(D.Refused):
        D.bind_profile(str(lost), environ={})


def test_consent_is_never_assumed_and_no_router_file_is_borrowed_in_desktop_mode(env, monkeypatch):
    from mvp import config
    monkeypatch.setenv("MVP_CONSENT_ASSUMED", "1")
    assert config.consent_assumed()
    monkeypatch.setenv("MVP_DESKTOP", "1")
    assert config.desktop() and not config.consent_assumed()
    src = open(os.path.join(EXP, "mvp", "refresh.py"), encoding="utf-8").read()
    assert "borrow = not config.desktop()" in src and src.count("if borrow:") == 2


# ---------------------------------------------------------------- the whole process, as a shell starts it
def start(profile, cwd, secret=SECRET, extra_env=None):
    e = {k: v for k, v in os.environ.items() if not k.startswith("MVP_") and k not in (
        "PYTHONPATH", "OPENAI_API_KEY", "GEMINI_API_KEY", "YOUTUBE_API_KEY", "ANTHROPIC_API_KEY",
        "DIGESTER_ANTHROPIC_API_KEY")}
    e.update(extra_env or {})
    p = subprocess.Popen([sys.executable, os.path.join(EXP, "mvp", "desktop.py"), "--profile", profile],
                         stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, cwd=cwd, env=e,
                         text=True)
    p.stdin.write(json.dumps({"secret": secret}) + "\n")
    p.stdin.flush()
    return p


def line(p):
    got = p.stdout.readline()
    return json.loads(got) if got.strip() else None


def test_a_shell_starts_it_reads_its_port_and_ends_it_by_closing_the_pipe(tmp_path):
    profile, cwd = str(tmp_path / "Application Support" / "profilé"), str(tmp_path)
    p = start(profile, cwd, extra_env={"MVP_CONSENT_ASSUMED": "1"})
    try:
        first = line(p)
        assert first["event"] == "listening" and first["protocol"] == 1 and 1024 < first["port"] != 8765
        base = f"http://127.0.0.1:{first['port']}"
        assert line(p) == {"event": "ready"}
        code, said = get(base, "/app/status")
        assert code == 200 and json.loads(said)["ready"] is True
        assert get(base, "/app/status", secret=None)[0] == 401 and get(base, "/")[0] == 404
        # one person, on an empty library inside the profile, who has agreed to nothing
        people = json.load(open(os.path.join(profile, "state", "people.json"), encoding="utf-8"))
        assert list(people) == ["local"]
        import sqlite3
        row = sqlite3.connect(os.path.join(profile, "state", "mvp.sqlite")).execute(
            "SELECT library, consent_version FROM people").fetchall()
        assert len(row) == 1 and row[0][0].startswith(os.path.join(profile, "state", "libraries")) and not row[0][1]
        p.stdin.close()                                      # the shell quit, or crashed
        assert p.wait(timeout=30) == 0
        assert line(p) == {"event": "stopped"} and p.stdout.read() == ""       # nothing else was on the pipe
        with pytest.raises(OSError):
            urllib.request.urlopen(base + "/app/status", timeout=3)            # the listener is gone
        assert SECRET not in p.stderr.read()
    finally:
        if p.poll() is None:
            p.kill()
    assert sorted(os.listdir(profile)) == ["accounting", "derived", "inbox", "profile.json", "state"]
    assert not any(n not in ("Application Support",) for n in os.listdir(cwd))  # nothing beside the profile
    # the same profile opens again; without its database it is refused and nothing is made in its place
    p = start(profile, cwd)
    try:
        assert line(p)["event"] == "listening" and line(p) == {"event": "ready"}
        p.stdin.write(json.dumps({"cmd": "quit"}) + "\n")
        p.stdin.flush()
        assert p.wait(timeout=30) == 0
    finally:
        if p.poll() is None:
            p.kill()
    os.rename(os.path.join(profile, "state", "mvp.sqlite"), os.path.join(str(tmp_path), "moved.sqlite"))
    p = start(profile, cwd)
    try:
        said = line(p)
        assert said["event"] == "error" and said["code"] == "profile_damaged" and p.wait(timeout=30) == 3
    finally:
        if p.poll() is None:
            p.kill()
    assert not os.path.exists(os.path.join(profile, "state", "mvp.sqlite"))


def test_no_secret_no_start(tmp_path):
    p = subprocess.Popen([sys.executable, os.path.join(EXP, "mvp", "desktop.py"), "--profile", str(tmp_path / "p")],
                         stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
                         env={k: v for k, v in os.environ.items() if not k.startswith("MVP_")})
    out, _ = p.communicate(json.dumps({"secret": "too short"}) + "\n", timeout=30)
    assert p.returncode == 3 and json.loads(out)["code"] == "no_secret" and not (tmp_path / "p").exists()


def test_the_start_line_carries_the_persons_keys_and_no_key_of_the_shells_environment_is_used():
    import io
    from mvp import desktop as D
    line = json.dumps({"secret": SECRET, "keys": {"OPENAI_API_KEY": "made-up-1", "ANTHROPIC_API_KEY": " ", "PATH": "/x",
                                                 "MVP_OPERATOR": "x", "GEMINI_API_KEY": 7}})
    secret, keys = D.read_start(io.StringIO(line + "\n"))
    assert secret == SECRET and keys == {"OPENAI_API_KEY": "made-up-1"}       # only known names, only real strings
    assert D.read_start(io.StringIO(json.dumps({"secret": SECRET}) + "\n")) == (SECRET, {})
    assert D.read_start(io.StringIO(json.dumps({"secret": SECRET, "keys": ["x"]}) + "\n")) == (SECRET, {})
    e = {"OPENAI_API_KEY": "the-terminals-own", "YOUTUBE_API_KEY": "the-terminals-own", "DIGESTER_ANTHROPIC_API_KEY": "x",
         "HOME": "/h"}
    D.bind_keys(keys, environ=e)
    assert e == {"OPENAI_API_KEY": "made-up-1", "HOME": "/h"}
