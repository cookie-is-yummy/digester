"""mvp111 (the outside review of 15 Dec): "Scroll through these" under an answer opens that answer's cards, not
every answer of the chat. Every library, title and message here is made up."""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import ga, tu, wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r38_search import LEAD, SAVES_Q  # noqa: E402
from mvp.tests.test_brain_r61_app_api import ORIGIN, app, call, chat  # noqa: E402,F401
from mvp.tests.test_brain_r63_sessions import SEARCH, grader, kept_of, search  # noqa: E402
from mvp.tests.test_slice2 import H  # noqa: E402

SECOND_Q = "and the lessons after it?"
LEAD2 = ("You saved Watercolor portrait lesson 3[r1.items[2]] on 5 October 2026[r1.items[2].when] and "
         "Watercolor portrait lesson 2[r1.items[1]] on 4 October 2026[r1.items[1].when].")


def two_answers(app, monkeypatch):
    """A chat with two answers whose cards differ. -> (chat id, [(response id, [card urls])])."""
    from mvp.brain import links as LK
    monkeypatch.setattr(LK, "SEARCH_LIMIT", 6)
    _c, _h, ev = chat(app)
    c = ev[0]["chatId"]
    _c, _h, ev2 = chat(app, SECOND_Q, chat_id=c, steps=[[tu("search", {"query": "watercolor ideas"})], [ga(LEAD2)]])
    out = []
    for e in (ev, ev2):
        out.append((next(x["id"] for x in e if x["type"] == "response"),
                    [x["media"]["url"] for x in e if x["type"] == "media"]))
    assert len(out[0][1]) == 1 and len(out[1][1]) == 2 and not set(out[0][1]) & set(out[1][1])
    return c, out


def test_the_button_under_an_earlier_answer_opens_that_answers_cards_only(app, monkeypatch):
    c, ((r1, cards1), (r2, cards2)) = two_answers(app, monkeypatch)
    code, got = search(app, session="s1", query=None, fromChatId=c, fromResponseId=r1, steps=[])
    assert code == 200 and [i["url"] for i in got["items"]] == cards1            # its own cards, in its own order
    row = kept_of(app, "s1")[1]["searches"][0]
    assert row["query"] == SAVES_Q and row["fromChatId"] == c                      # under the question it answered
    code, got = search(app, session="s2", query=None, fromChatId=c, fromResponseId=r2, steps=[])
    assert code == 200 and [i["url"] for i in got["items"]] == cards2
    assert kept_of(app, "s2")[1]["searches"][0]["query"] == SECOND_Q


def test_more_after_an_earlier_answer_searches_by_the_questions_up_to_it_and_no_later_one(app, monkeypatch):
    c, ((r1, cards1), (r2, _cards2)) = two_answers(app, monkeypatch)
    search(app, session="s1", query=None, fromChatId=c, fromResponseId=r1, steps=[])
    code, more = search(app, session="s1", query=None, more=True, steps=[[SEARCH], grader()])
    assert code == 200 and not set(cards1) & {i["url"] for i in more["items"]}
    said = json.dumps(app["bot"].brain_provider.sent[0][2])
    assert SAVES_Q in said and SECOND_Q not in said
    # the later answer's follow-up still names its subject by the question before it
    search(app, session="s2", query=None, fromChatId=c, fromResponseId=r2, steps=[])
    search(app, session="s2", query=None, more=True, steps=[[SEARCH], grader()])
    said = json.dumps(app["bot"].brain_provider.sent[0][2])
    assert SAVES_Q in said and SECOND_Q in said


def test_an_answer_that_is_not_this_chats_starts_nothing(app, monkeypatch):
    c, ((r1, _a), (_r2, _b)) = two_answers(app, monkeypatch)
    _c, _h, ev = chat(app, "another chat's question")
    other, r3 = ev[0]["chatId"], next(x["id"] for x in ev if x["type"] == "response")
    assert other != c
    assert search(app, session="s1", query=None, fromChatId=c, fromResponseId=r3, steps=[])[0] == 404
    assert search(app, session="s1", query=None, fromChatId=c, fromResponseId="r999999", steps=[])[0] == 404
    assert search(app, session="s1", query=None, fromChatId=other, fromResponseId=r1, steps=[])[0] == 404
    assert kept_of(app, "s1")[0] == 404                                            # and nothing was kept for it


def test_without_an_answer_named_the_chats_answers_come_together_as_before(app, monkeypatch):
    c, ((_r1, cards1), (_r2, cards2)) = two_answers(app, monkeypatch)
    for bad in (None, "", 7, "x" * 121):                                            # nothing usable named
        s = f"s{len(str(bad))}"
        more = {} if bad is None else {"fromResponseId": bad}
        code, got = search(app, session=s, query=None, fromChatId=c, steps=[], **more)
        assert code == 200 and [i["url"] for i in got["items"]] == cards2 + cards1   # newest answer first
        assert kept_of(app, s)[1]["searches"][0]["query"] == SECOND_Q
