"""mvp39 (DESIGN 36.10): the chat view. The footer of a chat core answer carries the answer's paragraphs with the
sources each one names or counts, and which messages it belongs to; the web channel serves the view at /chat with the
same token rule and adds only what a card needs from the item's own link. Made-up library, the fake provider."""
import os
import sys
import urllib.request

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import NOW, brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import ga, send, tu, wired  # noqa: E402,F401
from mvp.tests.test_brain_r38_search import ASK, SAVES_Q  # noqa: E402


@pytest.fixture()
def nxt(wired, monkeypatch):
    from mvp.selftest import WordPool
    monkeypatch.setenv("MVP_BRAIN_NEXT", "1")
    wired["bot"].pool = WordPool()
    return wired


def test_each_paragraph_carries_the_sources_it_names_and_the_ones_it_only_counts(nxt):
    from mvp import brainwire as bw
    r1 = [tu("search", {"query": "watercolor ideas", "limit": 6})]
    _o, _c, d0 = send(nxt, SAVES_Q, [r1, [ga("x")], [ga("x")]], ASK)
    n = d0["rec"]["calls"][0]["result"]["sheet"]["found"]["items"]
    lead = f"You have at least {n}[r1.found.items] watercolor items in your saves."
    point = "The nearest is Watercolor portrait lesson 1[r1.items[0]]."
    ch, got = nxt["ch"], []
    ch.send_meta = lambda h, meta: got.append(meta)
    ch.count = lambda h: len(nxt["sent"]) if isinstance(nxt.get("sent"), list) else 0
    _o, _c, d = send(nxt, SAVES_Q, [r1, [ga(lead, [point])]], ASK)
    assert d["decision"] == "sent", d["reason"]
    blocks = got[0]["blocks"]
    assert [b["kind"] for b in blocks] == ["lead", "point"] and blocks[0]["text"].startswith("You have at least")
    assert blocks[1]["refs"] == [1] and blocks[1]["counted"] == []          # named: a card under this paragraph
    assert blocks[0]["refs"] == [] and len(blocks[0]["counted"]) == n        # every row of the count, no card here
    assert "[r1" not in blocks[0]["text"] + blocks[1]["text"]
    assert [b["personal"] for b in blocks] == [False, False]
    said = bw.answer_blocks({"answer": {"lead": "You said you are \"new to this\".", "points": []}, "sources": {}})
    assert said[0]["personal"] is True
    assert got[0]["sources"][0]["via"] is None and isinstance(got[0]["covers"], int)
    assert bw.answer_blocks({"answer": {"lead": "", "points": []}, "sources": {}}) == []


def test_the_footer_says_which_messages_it_belongs_to_and_a_card_gets_only_its_own_links_fields():
    from mvp.channels.web import WebChannel
    ch = WebChannel(serve=False)
    assert ch.count("a") == 0
    ch.send("a", "the answer")
    ch.send_link("a", {"url": "https://www.youtube.com/watch?v=abcdefghijk", "title": "T", "platform": "youtube",
                       "video_id": "abcdefghijk"})
    assert ch.count("a") == 2
    ch.send_meta("a", {"covers": 2, "blocks": [], "chips": [], "sources": [
        {"n": 1, "kind": "item", "platform": "youtube", "url": "https://www.youtube.com/watch?v=abcdefghijk"},
        {"n": 2, "kind": "item", "platform": "instagram", "url": "https://www.instagram.com/reel/AbC_1/?x=1"},
        {"n": 3, "kind": "item", "platform": "youtube", "url": "https://evil.example/watch?v=abcdefghijk"},
        {"n": 4, "kind": "count", "what": "a count of your history"}]})
    src = ch.threads["a"][-1]["meta"]["sources"]
    assert src[0]["video_id"] == "abcdefghijk" and src[1]["permalink"] == "https://www.instagram.com/reel/AbC_1/"
    assert "video_id" not in src[2] and "video_id" not in src[3] and "permalink" not in src[3]


def test_the_chat_view_is_served_beside_the_test_page_with_its_token():
    from mvp.channels.web import WebChannel
    ch = WebChannel(port=0)
    try:
        page = urllib.request.urlopen(ch.base_url + "/chat", timeout=5).read().decode()
        assert ch.token in page and "__TOKEN__" not in page and 'id="thread"' in page and "Test tools" in page
        assert "fonts.googleapis" not in page and "<script src" not in page      # nothing is fetched to draw it
        old = urllib.request.urlopen(ch.base_url + "/", timeout=5).read().decode()
        assert "Bot test thread" in old
        with pytest.raises(Exception):
            urllib.request.urlopen(ch.base_url + "/api/state", timeout=5)          # no token, no state
    finally:
        ch.close()
