"""mvp36, after a founder's first run on their own machine: a failed model call gave the person "Something went wrong
on my side" and the terminal said nothing. The terminal now names the cause by type, HTTP status and the name of a
missing key, never by the error's text. Made-up messages and fakes only: no model call, no network, no money."""
import os
import sys
import urllib.error

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import NOW, brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired, send, good, P, OCT_Q  # noqa: E402,F401


def refused(code=401):
    return urllib.error.HTTPError("https://example.invalid/v1", code, "a body that names sk-made-up-0000", {}, None)


def test_the_line_names_the_type_and_the_status_and_never_the_errors_text():
    from mvp import llm
    line = llm.failure_line("reading a message", refused(401))
    assert line == "error: reading a message failed: HTTPError, HTTP 401 (the key was refused)"
    assert "credit" in llm.failure_line("x", refused(429)) and "HTTP 500" in llm.failure_line("x", refused(500))
    assert "sk-made-up" not in llm.failure_line("x", refused(401))
    assert llm.failure_line("x", RuntimeError("a title a person typed")) == "error: x failed: RuntimeError"


def test_a_missing_key_is_named_and_any_other_missing_name_is_not():
    from mvp import llm
    assert "OPENAI_API_KEY is not set" in llm.failure_line("x", KeyError("OPENAI_API_KEY"))
    assert llm.failure_line("x", KeyError("a title a person typed")) == "error: x failed: KeyError"


def test_the_bot_says_why_in_the_terminal_when_a_message_cannot_be_read(wired, capsys):
    def fails(_user):
        raise refused(401)
    out, _calls, _d = send(wired, "what should i cook tonight, any thoughts?", form=fails)
    err = capsys.readouterr().err
    assert "Something went wrong on my side" in out
    assert "error: reading a message failed: HTTPError, HTTP 401 (the key was refused)" in err
    assert "cook" not in err and "sk-made-up" not in err


def test_the_start_warnings_name_what_is_missing_and_say_nothing_when_all_is_set():
    from mvp import llm
    full = {"OPENAI_API_KEY": "x", "DIGESTER_ANTHROPIC_API_KEY": "sk-ant-y", "MVP_BRAIN": "1", "MVP_BRAIN_PEOPLE": "Sam"}
    assert llm.start_warnings(full) == []
    assert llm.start_warnings({"OPENAI_API_KEY": "x"}) == []          # the switch off: no Claude key is needed
    w = llm.start_warnings({"MVP_BRAIN": "1", "MVP_BRAIN_PEOPLE": "Sam"})
    assert len(w) == 2 and "OPENAI_API_KEY" in w[0] and "no Claude key" in w[1]
    w = llm.start_warnings({"OPENAI_API_KEY": "x", "ANTHROPIC_API_KEY": "sk-ant-y", "MVP_BRAIN": "1",
                            "MVP_BRAIN_PEOPLE": " , "})
    assert len(w) == 1 and "names nobody" in w[0]
    assert llm.start_warnings({"MVP_MODEL": "claude-haiku-5-5"}) == []   # section 20: a Claude text model reads messages
    assert all("x" not in line.split() and "y" not in line.split() for line in llm.start_warnings({"OPENAI_API_KEY": "x"}))


def test_a_key_in_the_wrong_variable_is_told_by_its_first_letters_only():
    from mvp import llm
    w = llm.start_warnings({"OPENAI_API_KEY": "sk-ant-made-up-0000", "DIGESTER_ANTHROPIC_API_KEY": "sk-made-up-1111"})
    assert len(w) == 2 and "OPENAI_API_KEY holds" in w[0] and "DIGESTER_ANTHROPIC_API_KEY does not start" in w[1]
    assert "0000" not in " ".join(w) and "1111" not in " ".join(w)


def test_a_network_failure_names_the_type_under_it_and_not_its_text():
    from mvp import llm
    e = urllib.error.URLError(ConnectionRefusedError("a host name and a made-up detail"))
    assert llm.failure_line("x", e) == "error: x failed: URLError, ConnectionRefusedError"
    import ssl
    line = llm.failure_line("x", urllib.error.URLError(ssl.SSLCertVerificationError("a made-up detail")))
    assert line.startswith("error: x failed: URLError, SSLCertVerificationError, this Python cannot check")
    assert "Install Certificates.command" in line and "made-up" not in line


def test_the_terminal_says_who_answered_a_switched_on_persons_message(wired, capsys):
    capsys.readouterr()
    send(wired, OCT_Q, good())
    assert "chat core: answered (H1)" in capsys.readouterr().err
    wired["clock"][0] += __import__("datetime").timedelta(minutes=1)
    send(wired, OCT_Q, [P().ProviderError("http 401 authentication_error")])
    err = capsys.readouterr().err
    assert "chat core: declined (provider: http 401 authentication_error); today's bot answers" in err
    assert "october" not in err.lower()


def test_the_terminal_says_nothing_about_the_chat_core_with_the_switch_off(wired, capsys, monkeypatch):
    monkeypatch.setenv("MVP_BRAIN", "0")
    capsys.readouterr()
    send(wired, OCT_Q)
    assert "chat core" not in capsys.readouterr().err
