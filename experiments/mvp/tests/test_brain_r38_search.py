"""mvp38 (DESIGN 36.1): the chat core's search of their own items, through today's engine (brain/searchback.py), behind
MVP_BRAIN_SEARCH. Made-up library, made-up messages, the fake provider and a word-ranking stand-in for the engine: no
model call, no network, no money."""
import os
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import NOW, brain, built, call, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import OCT_Q, PLAIN_LEAD, ga, requests_sent, send, tu, wired  # noqa: E402,F401

SAVES_Q = "any watercolor ideas in my saves?"
ASK = {"intent": "ask", "spec": {"when": {"type": "now"}, "content": {"goal": "watercolor ideas",
                                                                       "searches": ["watercolor"], "count": 3}}}
LEAD = "You saved Watercolor portrait lesson 1[r1.items[0]] on 3 October 2026[r1.items[0].when]."


def backend(e):
    from mvp.brain import searchback as SB
    from mvp.selftest import WordPool
    e["bot"].pool = WordPool()
    return SB.engine_search(e["bot"])


def items(envelope):
    return envelope["sheet"]["items"]


def test_a_search_goes_through_todays_engine_and_reads_fit_from_the_items_own_text(brain):
    r, _t = call(brain, "search", {"query": "sourdough", "how": "any"}, message="x", search=backend(brain))
    assert not r.get("is_error") and items(r), r
    assert all(i["fit"] == "clear" and "ourdough" in i["why_matched"] for i in items(r) if "ourdough" in i["title"])
    r, _t = call(brain, "search", {"query": "watercolor ideas"}, message="x", search=backend(brain))
    assert [i["item_id"] for i in items(r)][:3] == ["rsave0", "rsave1", "rsave2"]
    assert {i["fit"] for i in items(r)[:3]} == {"close"}          # one of the two words is in the text


def test_only_the_kind_asked_is_returned(brain):
    r, _t = call(brain, "search", {"query": "watercolor", "how": "opened"}, message="x", search=backend(brain))
    assert all(i["how"] == "opened" for i in items(r)) and "rsave0" not in [i["item_id"] for i in items(r)]


def test_a_private_topic_stays_out_unless_the_message_names_it(brain):
    r, _t = call(brain, "search", {"query": "dating", "how": "any"}, message="anything good?", search=backend(brain))
    assert not any("ating" in i["title"] for i in items(r)), r
    r, _t = call(brain, "search", {"query": "dating", "how": "any"}, message="my dating videos", search=backend(brain))
    assert any("ating" in i["title"] for i in items(r))


def test_a_ranking_that_fails_is_an_error_result_never_nothing_found(brain):
    from mvp.brain import searchback as SB

    class Dead:
        def search(self, lib, q, depth=300):
            return {"ids": [], "mode": "normal", "cost_usd": 0.0}
    brain["bot"].pool = Dead()
    r, _t = call(brain, "search", {"query": "sourdough"}, message="x", search=SB.engine_search(brain["bot"]))
    assert r.get("is_error"), r


def test_the_fit_rule():
    from mvp.brain import searchback as SB
    assert SB.fit_of("Pasta night ideas.", ["pasta", "night"]) == "clear"
    assert SB.fit_of("Pasta night ideas.", ["pasta", "recipe"]) == "close"
    assert SB.fit_of("Carbonara in ten minutes", ["pasta"]) == "weak"


def test_a_playlist_save_says_whether_it_was_ever_opened_and_the_result_counts_its_rows(brain):
    r, _t = call(brain, "search", {"query": "watercolor portrait"}, message="x", search=backend(brain))
    rows = items(r)
    assert rows[0]["item_id"] == "rsave0" and rows[0]["never_opened"] is True and rows[0]["last_opened"] is None
    assert all("never_opened" not in i for i in rows if i["platform"] == "instagram")   # a feed save was seen
    found = r["sheet"]["found"]
    hit = [i for i in rows if i["fit"] != "weak"]
    assert hit and found["items"] == len(hit) and sum(found["by_platform"].values()) == len(hit)
    assert found["has_weak_rows"] is (len(rows) > len(hit))
    assert found["never_opened"] == sum(1 for i in hit if i.get("never_opened"))


def near_only(e, n=8):
    """An engine that ranks by meaning alone: the first rows of the library, whatever the query's words."""
    def search(turn, query, how, start, end, limit):
        from mvp.brain import searchback as SB
        ids = sorted(turn.lib.view.items)[:n * 3]
        return {"items": [{"item_id": i, "fit": SB.fit_of(turn.lib.view.items[i].caption, SB.words_of(query)),
                           "why": None} for i in ids], "cost_usd": 0.0}
    search.opens = True
    return search


def test_rows_near_by_meaning_only_are_in_no_count(brain):
    r, _t = call(brain, "search", {"query": "woodworking", "how": "any"}, message="x", search=near_only(brain))
    rows = items(r)
    assert rows and {i["fit"] for i in rows} == {"weak"}
    assert r["sheet"]["found"] == {"items": 0, "by_platform": {}, "never_opened": 0, "has_weak_rows": True}


def test_the_eval_engines_results_keep_their_shape(brain):
    """The frozen eval's stand-in engine asks for none of the new fields."""
    from mvp.tests.fakes.fake_brain import FakeEngine
    r, _t = call(brain, "search", {"query": "watercolor portrait"}, message="x", search=FakeEngine())
    assert "found" not in r["sheet"] and all("never_opened" not in i for i in items(r))


# ---------------------------------------------------------------- the wiring
def test_with_the_switch_on_a_search_answer_of_the_chat_core_is_sent_with_its_item(wired, monkeypatch):
    monkeypatch.setenv("MVP_BRAIN_SEARCH", "1")
    from mvp.selftest import WordPool
    wired["bot"].pool = WordPool()
    out, _c, d = send(wired, SAVES_Q, [[tu("search", {"query": "watercolor ideas"})], [ga(LEAD)]], ASK)
    assert d["decision"] == "sent", (d["reason"], d.get("rec", {}).get("answer"))
    assert "Watercolor portrait lesson 1" in out and requests_sent(wired["bot"]) == 2


def test_with_the_switch_off_a_search_still_declines_the_turn(wired):
    _out, _c, d = send(wired, OCT_Q, [[tu("search", {"query": "october"})], [ga(PLAIN_LEAD)]])
    assert d["reason"] == "search_or_learned" and requests_sent(wired["bot"]) == 1


def test_with_the_switch_on_learned_still_declines_the_turn(wired, monkeypatch):
    monkeypatch.setenv("MVP_BRAIN_SEARCH", "1")
    _out, _c, d = send(wired, OCT_Q, [[tu("learned", {"topic": "october"})], [ga(PLAIN_LEAD)]])
    assert d["reason"] == "search_or_learned" and requests_sent(wired["bot"]) == 1


def test_a_count_of_rows_that_only_rank_near_is_refused(wired, monkeypatch):
    """ "At least 8 woodworking videos" over rows that never name woodworking: no cell holds the number, so the lead
    does not go out as the model's."""
    from mvp import brainwire as bw
    monkeypatch.setenv("MVP_BRAIN_SEARCH", "1")
    monkeypatch.setattr(bw.SB, "engine_search", lambda bot: near_only(None))
    lead2 = "You have at least 8 woodworking videos[r1.found.items] in your saves."
    ask = {"intent": "ask", "spec": {"when": {"type": "now"}, "content": {"goal": "woodworking",
                                                                           "searches": ["woodworking"], "count": 3}}}
    out, _c, d = send(wired, "any woodworking in my saves?",
                      [[tu("search", {"query": "woodworking", "how": "any", "limit": 8})], [ga(lead2)], [ga(lead2)]], ask)
    assert "at least 8" not in (out or "") and d.get("rec", {}).get("lead_source") != "model", (out, d["reason"])
