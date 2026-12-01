"""mvp48: nothing goes to the older bot after the chat core took a message, and the links-only mode (as many fitting
items as there are, scored by code, a floor, ranked, then shown in a mixed order). Made-up library and words only."""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import OCT, OCT_Q, TRUE_LEAD, ga, requests_sent, send, tu, wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r38_search import ASK, SAVES_Q, backend  # noqa: E402
from mvp.tests.test_slice2 import H  # noqa: E402


# ---------------------------------------------------------------- the score, the floor, the order
def row(i, fit, views=None, likes=None, rid="r1", iid=None):
    return {"ref": f"{rid}.items[{i}]", "item_id": iid or f"{rid}-{i}", "fit": fit, "title": f"T{i}",
            **({"video_views": views, "video_likes": likes} if views else {})}


def test_a_weak_row_never_passes_and_a_row_with_no_counts_is_neither_helped_nor_hurt():
    from mvp.brain import links as LK
    found = [(row(0, "clear"), 0.0), (row(1, "close"), 0.5), (row(2, "weak"), 0.0),
             (row(3, "weak", views=9_000_000, likes=900_000), 0.0), (row(4, "close"), 1.0),
             (row(5, "close", views=2_000_000, likes=150_000), 1.0)]
    picks, read = LK.pick(found)
    refs = [p["ref"] for p in picks]
    assert read == 6 and refs[0] == "r1.items[0]" and picks[0]["match"] == "Strong match"
    assert "r1.items[2]" not in refs and "r1.items[3]" not in refs      # weak: out, however well the video did
    assert "r1.items[4]" not in refs and "r1.items[5]" in refs          # row 30 of 30, close: only a well received one
    assert picks[0]["quality"] == LK.NEUTRAL                             # no public counts (an Instagram post)
    assert all(p["score"] >= LK.FLOOR for p in picks) and refs == [p["ref"] for p in sorted(
        picks, key=lambda p: -p["score"])]


def test_the_last_row_of_a_short_search_is_not_marked_down_for_being_last():
    from mvp.brain import links as LK
    from mvp.brain import verify as V
    rows = [dict(row(i, "close"), platform="instagram") for i in range(2)]
    results = {"r1": {"rid": "r1", "tool": "search", "sheet": {"kind": "search", "items": rows}, "meta": {}}}
    rec = {"calls": [{"name": "search", "result": {"rid": "r1"}}]}
    found = LK.rows_of(rec, V.Ledger(results))
    assert [round(p, 3) for _r, p in found] == [0.0, round(1 / (LK.SEARCH_LIMIT - 1), 3)]
    picks, _ = LK.pick(found)
    assert len(picks) == 2                                               # both close rows are linked
    assert LK.by_platform(found, picks) == {"instagram": {"read": 2, "linked": 2, "weak": 0}}


def test_an_item_found_by_two_searches_counts_once_and_ranks_higher_and_the_cut_keeps_the_best():
    from mvp.brain import links as LK
    one, _ = LK.pick([(row(0, "close", iid="a"), 0.3)])
    two, read = LK.pick([(row(0, "close", iid="a"), 0.3), (row(2, "close", rid="r2", iid="a"), 0.6)])
    assert read == 1 and len(two) == 1 and two[0]["score"] > one[0]["score"]
    many = [(row(i, "clear"), i / 49) for i in range(50)]
    picks, _ = LK.pick(many)
    assert len(picks) == LK.LINKS_MAX and picks[0]["ref"] == "r1.items[0]"
    assert {p["ref"] for p in picks} == {f"r1.items[{i}]" for i in range(LK.LINKS_MAX)}


def test_the_shown_order_is_mixed_holds_the_same_links_and_is_the_same_for_the_same_message():
    from mvp.brain import links as LK
    picks, _ = LK.pick([(row(i, "clear"), i / 19) for i in range(20)])
    a, b = LK.shown_order(picks, "x|1"), LK.shown_order(picks, "x|1")
    assert a == b and a != picks and sorted(p["ref"] for p in a) == sorted(p["ref"] for p in picks)
    assert LK.shown_order(picks, "x|2") != a


# ---------------------------------------------------------------- the mode, wired
def test_links_only_sends_the_scored_links_after_the_search_round_with_no_answer_asked_for(smart):
    from mvp import brainwire as BW
    from mvp.brain import links as LK
    backend(smart)
    assert BW.set_links(smart["bot"], H, True) and not BW.set_links(smart["bot"], H, "yes")
    metas = []
    smart["ch"].send_meta = lambda h, meta: metas.append(meta)
    r1 = [tu("search", {"query": "watercolor portrait lesson", "limit": 6}),
          tu("search", {"query": "watercolor painting ideas", "limit": 6})]
    out, _c, d = send(smart, SAVES_Q, [r1], ASK)            # one model round only: a second would fail the script
    assert d["decision"] == "sent" and requests_sent(smart["bot"]) == 1, d
    rec = d["rec"]
    lk = rec["links"]
    assert "links_stop" in rec["events"] and len(lk["ranked"]) >= 3, lk
    assert [p["score"] for p in lk["ranked"]] == sorted((p["score"] for p in lk["ranked"]), reverse=True)
    assert all(p["score"] >= LK.FLOOR for p in lk["ranked"])
    assert sorted(lk["shown"]) == sorted(p["ref"] for p in lk["ranked"])
    assert len(set(p["item_id"] for p in lk["ranked"])) == len(lk["ranked"])              # one link an item
    assert rec["answer"]["lead"] == "" and not rec["answer"]["points"]
    assert sum(d["linked"] for d in lk["by_platform"].values()) == len(lk["ranked"])
    assert not BW.links_on(smart["bot"], "+15550009999")                 # the switch is this person's only
    assert "match" in out and "watercolor" in out.lower(), out
    m = metas[-1]
    assert m["links"] is True and not m["blocks"]
    assert all(s["match"] in ("Strong match", "Good match", "Fair match") for s in m["sources"])
    assert len(m["sources"]) == len(lk["ranked"])


def test_links_only_searches_their_words_itself_when_the_model_called_no_search_and_says_so_when_nothing_fits(smart):
    from mvp import brainwire as BW
    from mvp.brain import links as LK
    backend(smart)
    BW.set_links(smart["bot"], H, True)
    out, _c, d = send(smart, SAVES_Q, [[ga("Here you go.")]], ASK)
    assert d["decision"] == "sent" and d["rec"]["links"]["ranked"], d
    assert "Here you go" not in out
    BW.set_links(smart["bot"], H, True)
    out, _c, d = send(smart, "any zzqx vvkw in my saves?", [[tu("search", {"query": "zzqx vvkw"})]], ASK)
    assert d["decision"] == "sent" and not d["rec"]["links"]["ranked"] and LK.NONE_LINE in out, (out, d)


def test_with_the_switch_off_a_search_keeps_its_own_limit_and_the_answer_is_asked_for(smart):
    backend(smart)
    r1 = [tu("search", {"query": "watercolor portrait lesson", "limit": 3})]
    form = ga("Watercolor portrait lesson 1[r1.items[0]] is in your saves.", items=[{"ref": "r1.items[0]"}])
    out, _c, d = send(smart, SAVES_Q, [r1, [form]], ASK)
    assert d["decision"] == "sent" and "links" not in d["rec"], d
    assert len(d["rec"]["calls"][0]["result"]["sheet"]["items"]) <= 3


# ---------------------------------------------------------------- nothing goes to the older bot after the turn
def test_a_lead_that_claims_an_action_is_written_again_in_the_turn(smart):
    from mvp import brainwire as BW
    notes = []
    smart["ch"].core_note = lambda h, note: notes.append(note)
    r1 = [tu("breakdown", {"by": "channel", "window": OCT["window"]})]
    # every cell is right; the claim is the only fault
    bad = ga("I've emailed you that in October 2026 Clip Factory[r1.channels[0]] led with "
             "61[r1.channels[0].items] videos.")
    out, _c, d = send(smart, OCT_Q, [r1, [bad], [ga(TRUE_LEAD)]])
    assert d["decision"] == "sent" and d["rec"]["lead_source"] == "model_after_repair", d
    assert "Clip Factory" in out and "emailed" not in out
    # the check itself refuses most such sentences ("outcome"); the wiring's rule is the net under it
    why = d["rec"]["verdicts"][0]["outcomes"][0]["reasons"]
    assert set(why) & {"outcome", "claimed_action"} and d["rec"]["verdicts"][1]["lead_ok"], why
    rule = BW.claim_rule(d["turn"])
    assert rule("I've emailed you the list.")[0] == "claimed_action" and rule("Clip Factory led October.") is None
    # the claim written twice: code's own lead goes out, and the page is still told why
    out, _c, d = send(smart, OCT_Q, [r1, [bad], [bad]])
    assert d["decision"] == "sent" and "emailed" not in out and out.strip(), (out, d)
    assert notes[-1]["answered"] is True


def test_a_turn_whose_model_request_fails_ends_in_the_chat_cores_own_line_not_the_older_bot(smart):
    from mvp import brainwire as BW
    out, c, d = send(smart, OCT_Q, [])                       # the provider has nothing to play: the request fails
    assert d["decision"] == "sent" and (d.get("line") or d.get("kept_after")), d
    assert out.strip() and "mvp_answer" not in c and "mvp_compose" not in c, (out, c)
    assert BW.LINE in out or "Ask me again" in out


def test_an_answer_with_a_hand_back_goes_out_with_codes_line_and_the_old_way_comes_back_by_its_switch(smart, monkeypatch):
    from mvp.brain import answer as A
    r1 = [tu("breakdown", {"by": "channel", "window": OCT["window"]})]
    form = ga(TRUE_LEAD, hand_back={"kind": "other", "words": "top channels during october"})
    out, _c, d = send(smart, OCT_Q, [r1, [form]])
    assert d["decision"] == "sent" and d.get("kept_after") == "hand_back", d
    assert "Clip Factory" in out and A.HAND_BACK_LINE in out
    monkeypatch.setenv("MVP_HAND_OVER", "1")
    out, _c, d = send(smart, OCT_Q, [])
    assert d["decision"] == "declined", d


def test_the_page_is_told_when_the_chat_core_kept_its_answer_or_said_its_line(smart):
    notes = []
    smart["ch"].core_note = lambda h, note: notes.append(note)
    send(smart, OCT_Q, [])
    assert notes[-1]["answered"] is True and notes[-1]["after"], notes[-1]


# ---------------------------------------------------------------- the engine's own steps, and the page's switch
def test_the_engines_own_steps_reach_the_debug_lines_and_a_search_without_the_re_rank_is_kept_apart(brain, monkeypatch):
    from mvp import retrieve
    from mvp.brain import searchback as SB
    asked = []

    class Pool:
        def search(self, lib, query, **kw):
            asked.append(kw)
            return {"ids": ["a"], "mode": "normal", "cost_usd": 0.0,
                    "latency": {"rewrite_s": 2.5, "embed_s": 0.4, "local_s": 0.1, "refine_s": 3.0}}

    class Store:
        def __init__(self):
            self.rows = {}

        def cache_get(self, table, key, since):
            return self.rows.get(key)

        def cache_put(self, table, key, value, **kw):
            self.rows[key] = value

        def x(self, *a):
            pass

    st = Store()
    monkeypatch.setattr(retrieve.config, "RANKED_CACHE_HOURS", 24)
    lib = brain["lib"] if isinstance(brain, dict) and "lib" in brain else os.getcwd()
    r = retrieve.ranked(Pool(), lib, "paper cranes", store=st)
    assert r["latency"]["refine_s"] == 3.0 and asked[-1] == {}
    assert retrieve.ranked(Pool(), lib, "paper cranes", store=st).get("cached") and len(asked) == 1
    retrieve.ranked(Pool(), lib, "paper cranes", store=st, refine=False)
    assert asked[-1] == {"refine": False} and len(st.rows) == 2          # its own kept list
    assert not SB.skip_refine()
    monkeypatch.setenv("MVP_SEARCH_REFINE", "0")
    assert SB.skip_refine()
    assert [n for _k, n in SB.ENGINE_STEPS] == ["query rewrite (model)", "query vectors", "ranking", "re-rank (model)"]


def test_the_pages_switch_is_one_persons_and_takes_true_or_false_only(smart):
    from mvp import brainwire as BW
    from mvp.channels.web import WebChannel
    ch = WebChannel(serve=False)
    ch.attach(smart["bot"])
    assert ch.core_state(H)["links"] is False
    assert BW.set_links(smart["bot"], H, True) and ch.core_state(H)["links"] is True
    assert not BW.set_links(smart["bot"], H, 1) and not BW.set_links(smart["bot"], None, True)
    assert BW.set_links(smart["bot"], H, False) and ch.core_state(H)["links"] is False
    page = open(os.path.join(os.path.dirname(HERE), "channels", "chat_page.html")).read()
    assert 'id="links"' in page and "/api/links" in page and "s.match" in page


def test_the_wirings_rule_refuses_a_kept_sentence_and_names_its_reason():
    from types import SimpleNamespace as NS
    from mvp.brain import loop as BL
    o = NS(where="lead", kept=True, sent="Done, I've emailed it.", reasons=[], notes={})
    v = NS(form_error=None, outcomes=[o], lead_ok=False, repair=False)
    BL._sentence_rule(v, NS(sentence_check=lambda s: ("claimed_action", "says it was done")))
    assert o.reasons == ["claimed_action"] and o.sent is None and v.repair is True
    o2 = NS(where="lead", kept=True, sent="You said \"x\".", reasons=[], notes={})
    BL._sentence_rule(NS(form_error=None, outcomes=[o2], lead_ok=False, repair=False),
                      NS(sentence_check=lambda s: "not their words"))
    assert o2.reasons == ["unbacked_quote"]


def test_the_debug_lines_split_the_time_before_the_turn_and_keep_an_engine_steps_name_whole():
    from mvp import brainwire as BW
    rec = {"seconds": 2.0, "spans": [["tool:search", 0.5, 1.5, {"parts": {"engine: query rewrite (model)": 1.2}}]]}
    BW.wire_span(rec, "before", 4.5, first=True, parts={"thread and personal context": 4.1})
    lines = " | ".join(BW.timing_detail(rec))
    assert "thread and personal context 4.1 s" in lines and "engine: query rewrite (model) 1.2 s" in lines, lines


def test_same_title_rows_are_counted_through_the_librarys_title_index_as_before(smart):
    from mvp import history as Hm
    from mvp.brain import tools as TL
    from mvp.tests.test_brain_tools import turn
    t = turn(smart, "x")
    view = t.lib.view
    by = TL.title_index(view)
    assert by is TL.title_index(view) and sum(len(v) for v in by.values()) == len(view.items)   # built once
    for kinds in (set(Hm.HOW_KINDS["watched"]), set(Hm.HOW_KINDS["saved"])):
        whole = TL._same_titles(t, kinds)                                  # the old way: every title read
        some = sorted(whole, key=lambda k: -whole[k])[:25] + ["no such title"]
        assert TL._same_titles(t, kinds, titles=some) == {k: whole[k] for k in some if k in whole}


def test_what_a_first_message_waits_for_is_read_at_start(smart):
    from mvp import brainwire as BW
    from mvp.brain import tools as TL
    TL._TITLES.clear()
    assert BW.warm_start(smart["bot"], wait=True) is not None
    assert TL._TITLES                                                       # the titles are read before any message
