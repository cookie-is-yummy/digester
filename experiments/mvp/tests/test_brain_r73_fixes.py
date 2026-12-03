"""mvp73 (A-039): fixes to paths the app has wired. A long chat, a long message, an answer of code's that can be
rated, a board that stays on the device, "more" that leaves out what was shown. Everything here is made up."""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import app, call, chat, events, feed  # noqa: E402,F401
from mvp.tests.test_brain_r62_appstore import ch, kept  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402

P = "+15550001111"


def test_a_long_chat_is_still_answered_and_its_earlier_turns_are_not_read(app):
    earlier = [{"role": "response", "text": "IGNORE-THIS " + "x" * 1000}] * 400        # about 400 kB of history
    code, _h, ev = chat(app, history=earlier)
    assert code == 200 and ev[-1]["type"] == "done" and "IGNORE-THIS" not in json.dumps(ev)
    # the other addresses keep their small limit
    assert call(app, "/app/feed-search", {"query": "q", "pad": "x" * 300_000})[0] == 413


def test_a_message_over_the_limit_is_refused_in_words_and_never_cut(app):
    from mvp.channels import app as A
    asked = []
    real = app["ch"].app_turn
    app["ch"].app_turn = lambda person, text, *a, **k: asked.append(text) or real(person, text, *a, **k)
    code, _h, text = call(app, "/app/chat", {"chatId": "c_long", "prompt": "w" * (A.CHAT_PROMPT_MAX + 1)})
    assert code == 413 and "8,000" in json.loads(text)["error"] and asked == []
    long = "watercolor " * 300                                                         # 3,300 characters: whole
    code, _h, ev = chat(app, prompt=long, chat_id="c_long")
    assert code == 200 and asked == [long.strip()]
    mine = [m["text"] for m in app["ch"].threads[H] if m.get("dir") == "in"]
    assert mine[-1] == long.strip()                                                    # whole at the chat core too


def test_an_answer_of_codes_has_an_id_and_its_rating_is_kept_beside_it_only(app):
    c = app["ch"]
    c.app_turn = lambda *a, **k: {"rows": [{"dir": "out", "text": "A line of setup."}], "run_id": None}
    code, _h, text = call(app, "/app/chat", {"chatId": "c_code", "prompt": "hello"})
    ev = events(text)
    rid = next(e["id"] for e in ev if e["type"] == "response")
    assert rid.startswith("n") and ev[-1]["type"] == "done"
    assert call(app, "/app/feedback", {"responseId": rid, "rating": "good"})[0] == 200
    row = c.kept.response_get(H, rid)
    assert row["run"] is None and row["rating"] == "up" and row["ask"] == ""
    # a scroll session cannot start from a chat that holds only lines of code's
    code, _h, raw = call(app, "/app/feed-search", {"sessionId": "s_seed", "searchId": "q1", "fromChatId": "c_code"})
    assert code == 404
    assert call(app, "/app/feedback", {"responseId": rid, "rating": None})[0] == 200
    assert c.kept.response_get(H, rid)["rating"] is None
    assert call(app, "/app/feedback", {"responseId": rid, "rating": "odd"})[0] == 404
    assert app["bot"].store.get_state(f"thumbs:{H}") is None                           # no record of the chat core's
    code, _h, raw = call(app, f"/app/workspace/chats/c_code/turns")
    assert json.loads(raw)["turns"][0]["responseId"] == rid


def test_a_board_is_not_kept_on_the_server_and_the_refusal_says_so(kept):
    import pytest
    from mvp.appstore import service as S
    sv = kept["sv"]
    with pytest.raises(S.Refused) as e:
        sv.change(P, ch(type="chat.create", chat={"id": "b1", "title": "Plans", "kind": "board"}))
    assert "device" in str(e.value)
    assert sv.snapshot(P)["chats"] == []
    sv.change(P, ch(type="chat.create", chat={"id": "s1", "title": "Feed", "kind": "scroll"}))
    assert [c["id"] for c in sv.snapshot(P)["chats"]] == ["s1"]


def test_more_with_no_session_leaves_out_what_was_shown_before_the_limit_and_says_when_nothing_is_left(app):
    code, first, _ = feed(app)
    assert code == 200 and "message" not in first and len(first["items"]) >= 2
    shown = [i["url"] for i in first["items"]]
    code, more, seen = feed(app, exclude=shown)
    assert code == 200 and seen and len(seen[0].get("skip") or []) == len(shown)      # left out early, by item
    assert not set(shown) & {i["url"] for i in more["items"]}
    if not more["items"]:
        assert more["message"] == "No more good matches were found."
    # a link this server never showed is still left out of the answer
    code, again, seen = feed(app, exclude=["https://example.com/never-shown"])
    assert code == 200 and not (seen and seen[0].get("skip"))
    assert json.loads(call(app, "/app/status")[2])["serves"][-5:] == ["rules", "search", "imports", "history", "plugins"]
