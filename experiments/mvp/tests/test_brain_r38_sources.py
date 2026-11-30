"""mvp38 (DESIGN 36.2, 36.4): code's citations of a chat core answer (brain/sources.py) and its step lines. Made-up
library and messages, the fake provider, a word-ranking stand-in for the engine: no model call, no network, no money."""
import os
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import NOW, brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import OCT_Q, good, ga, send, tu, wired  # noqa: E402,F401
from mvp.tests.test_brain_r38_search import ASK, LEAD, SAVES_Q  # noqa: E402

SEARCH = [[tu("search", {"query": "watercolor ideas"})], [ga(LEAD)]]


@pytest.fixture()
def nxt(wired, monkeypatch):
    from mvp.selftest import WordPool
    monkeypatch.setenv("MVP_BRAIN_NEXT", "1")
    wired["bot"].pool = WordPool()
    return wired


def test_an_item_a_sentence_cites_goes_out_as_a_source_with_its_link(nxt):
    out, _c, d = send(nxt, SAVES_Q, SEARCH, ASK)
    assert d["decision"] == "sent"
    assert "• Watercolor portrait lesson 1 · Wet Paper · saved on 3 October 2026" in out
    src = d["rec"]["sources"]
    assert [s["kind"] for s in src["sources"]] == ["item"] and src["counts"] == {"items": 1, "results": 0}
    s = src["sources"][0]
    assert s["item_id"] == "rsave0" and s["platform"] == "youtube" and s["url"].startswith("https://")
    assert src["chips"] == [{"platform": "youtube", "items": 1}]
    assert src["sentences"] == [{"where": "lead", "index": 0, "refs": [1]}]


def test_a_number_is_cited_to_the_count_it_came_from(nxt):
    _out, _c, d = send(nxt, OCT_Q, good())
    src = d["rec"]["sources"]
    assert [(s["kind"], s["tool"]) for s in src["sources"]] == [("count", "breakdown")]
    assert src["sources"][0]["window"] and src["sources"][0]["base"]
    assert all(x["refs"] == [1] for x in src["sentences"]) and src["chips"] == []


def test_with_the_part_off_the_answer_goes_out_as_before(wired, monkeypatch):
    from mvp.selftest import WordPool
    monkeypatch.setenv("MVP_BRAIN_SEARCH", "1")
    wired["bot"].pool = WordPool()
    out, _c, d = send(wired, SAVES_Q, SEARCH, ASK)
    assert d["decision"] == "sent" and "sources" not in d["rec"] and "•" not in out


def test_a_source_is_only_what_the_check_verified(nxt):
    """A sentence the check refused cites nothing: its item is no source."""
    bad = "You saved Watercolor portrait lesson 1[r1.items[0]] on 9 October 2026[r1.items[0].when]."
    script = [[tu("search", {"query": "watercolor ideas"})], [ga(bad)], [ga(bad)]]
    _out, _c, d = send(nxt, SAVES_Q, script, ASK)
    assert not [s for s in (d["rec"].get("sources") or {}).get("sources", []) if s["kind"] == "item"] \
        or d["rec"]["lead_source"] != "model", d["rec"].get("sources")


def test_a_channel_that_draws_them_gets_the_steps_and_the_footer(nxt):
    ch, got = nxt["ch"], {"steps": [], "meta": []}
    ch.step = lambda h, words: got["steps"].append(words)
    ch.send_meta = lambda h, meta: got["meta"].append(meta)
    try:
        send(nxt, SAVES_Q, SEARCH, ASK)
    finally:
        del ch.step, ch.send_meta
    assert got["steps"] == ["Thinking", "Searching your items", "Thinking"], got["steps"]
    assert len(got["meta"]) == 1 and got["meta"][0]["counts"]["items"] == 1 and "seconds" in got["meta"][0]


def test_the_test_page_keeps_the_footer_and_clears_the_steps():
    from mvp.channels.web import WebChannel
    ch = WebChannel.__new__(WebChannel)
    import itertools
    import threading
    from datetime import timedelta
    ch._ids, ch.lock, ch.steps, ch.threads, ch.stamp, ch.offset = itertools.count(1), threading.Lock(), {}, {}, "t", \
        timedelta(0)
    ch.step("a", "Thinking")
    ch.step("a", "Thinking")
    ch.step("a", "Searching your items")
    assert [x["text"] for x in ch.steps["a"]] == ["Thinking", "Searching your items"]
    ch.send_meta("a", {"sources": [], "chips": []})
    assert "a" not in ch.steps and ch.threads["a"][-1]["meta"] == {"sources": [], "chips": []}


def test_an_item_named_by_its_title_alone_is_a_source(nxt):
    lead = "The nearest of your saves is Watercolor portrait lesson 1[r1.items[0]]."
    _out, _c, d = send(nxt, SAVES_Q, [[tu("search", {"query": "watercolor ideas"})], [ga(lead)]], ASK)
    src = d["rec"]["sources"]
    assert [s["item_id"] for s in src["sources"]] == ["rsave0"] and src["sentences"][0]["refs"] == [1]
