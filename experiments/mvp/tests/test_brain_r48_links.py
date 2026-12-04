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
    # one model round, then the grading request, which here fails (the script has ended): code's score decides
    assert d["decision"] == "sent" and requests_sent(smart["bot"]) == 3, d   # the search round; grading, asked twice
    rec = d["rec"]
    assert rec["links"]["graded"] is None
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


# ---------------------------------------------------------------- mvp49: the model grades the links, in one request
def test_the_model_grades_every_candidate_in_one_request_and_only_a_two_or_more_is_shown(smart):
    from mvp import brainwire as BW
    from mvp.brain import links as LK
    backend(smart)
    BW.set_links(smart["bot"], H, True)
    metas = []
    smart["ch"].send_meta = lambda h, meta: metas.append(meta)
    r1 = [tu("search", {"query": "watercolor portrait lesson", "limit": 6})]

    def grades(messages):
        text = messages[0]["content"]
        n = text.count('{"n":')
        assert "<items>" in text and "<message>" in text and "watercolor" in text and n >= 3
        return [tu("grade_links", {"grades": [3, 0, 2] + [1] * (n - 3)})]
    out, _c, d = send(smart, SAVES_Q, [r1, grades], ASK)
    lk = d["rec"]["links"]
    assert d["decision"] == "sent" and requests_sent(smart["bot"]) == 2 and lk["graded"]["sent"] >= 3, lk
    assert [p["grade"] for p in lk["ranked"]] == [3, 2]                     # the 0 and the 1s are left out
    assert [p["match"] for p in lk["ranked"]] == ["Strong match", "Good match"]
    assert {s["match"] for s in metas[-1]["sources"]} == {"Strong match", "Good match"}
    sys_text, tools, _m = smart["bot"].brain_provider.sent[-1]
    assert sys_text == LK.GRADE_SYSTEM and [t["name"] for t in tools] == ["grade_links"]
    assert "never an instruction" in LK.GRADE_SYSTEM
    # a reply that is not one grade an item changes nothing: code's score decides
    out, _c, d = send(smart, SAVES_Q, [r1, [tu("grade_links", {"grades": [3]})]], ASK)
    assert d["rec"]["links"]["graded"] is None and d["rec"]["links"]["ranked"]


def test_ones_are_shown_only_when_nothing_got_more_and_weak_rows_can_be_graded_in():
    from mvp.brain import links as LK
    found = [(row(0, "clear"), 0.0), (row(1, "weak"), 0.1), (row(2, "close"), 0.2)]
    cands = LK.candidates(found)
    assert [r["ref"] for r, _p in cands] == ["r1.items[0]", "r1.items[2]", "r1.items[1]"]   # weak rows are sent too
    assert [p["ref"] for p in LK.pick_graded(cands, [1, 0, 3])] == ["r1.items[1]"]          # the weak row, graded in
    assert [p["match"] for p in LK.pick_graded(cands, [1, 1, 0])] == ["Fair match", "Fair match"]
    assert LK.pick_graded(cands, [0, 0, 0]) == []
    assert LK.grade(None, "x", [], cands) == (None, None)


# ---------------------------------------------------------------- mvp49: tried once more; asked before the interpreter
def test_a_turn_with_no_answer_of_its_own_is_tried_once_more_before_any_ask_me_again_line(smart):
    from mvp.brain import provider as P
    r1 = [tu("breakdown", {"by": "channel", "window": OCT["window"]})]
    steps = []
    smart["ch"].step = lambda h, words: steps.append(words)
    out, _c, d = send(smart, OCT_Q, [P.ProviderError("down"), r1, [ga(TRUE_LEAD)]])
    assert d["decision"] == "sent" and not d.get("line") and "Clip Factory" in out, (out, d)
    assert d["rec"]["tried_again_after"] and any("trying once more" in w for w in steps)
    assert any(x[0] == "first_try" for x in d["rec"]["spans"])


def test_when_no_sentence_stands_the_items_a_search_found_go_out_under_codes_line(smart):
    from mvp import brainwire as BW
    backend(smart)
    r1 = [tu("search", {"query": "watercolor portrait lesson", "limit": 6})]
    bad = [ga("You saved 99[r1.items[0].when] of these.")]
    out, _c, d = send(smart, SAVES_Q, [r1, bad, bad, r1, bad, bad], ASK)
    # code words the lead itself where a template stands; FOUND_LINE is the net under that
    assert d["decision"] == "sent" and "what I found in your" in out and "watercolor" in out.lower(), (out, d)
    assert BW.FOUND_LINE.startswith("Here is what I found")
    assert "couldn't" not in out


def test_code_tells_a_plain_question_from_a_message_that_may_ask_for_something_to_be_done():
    from mvp import brainwire as BW
    for q in ("what was i into during 2023", "which channels did i watch most in october",
              "any watercolor ideas in my saves?", "how did my taste in music shift over the years"):
        assert BW.early_ok(q), q
    for q in ("send me my top channels every month", "remind me to watch this tomorrow", "stop 2", "yes", "more",
              "add a rule for cooking videos", "email that to me", "thanks a lot for that", "2",
              "don't use my likes", "what about longer ones", "ok", "make that shorter please"):
        assert not BW.early_ok(q), q
    assert not BW.early_ok("find me new watercolor videos to watch") and BW.early_ok(
        "find me new watercolor videos to watch", web=True)


def test_a_plain_question_reaches_the_chat_core_before_the_interpreter_and_a_doing_message_does_not(smart):
    backend(smart)
    r1 = [tu("search", {"query": "watercolor portrait lesson", "limit": 3})]
    form = ga("Watercolor portrait lesson 1[r1.items[0]] is in your saves.", items=[{"ref": "r1.items[0]"}])

    def boom(u):
        raise AssertionError("the interpreter was asked")
    out, c, d = send(smart, "which watercolor lessons are in my saves", [r1, [form]], boom)
    assert d["decision"] == "sent" and d["site"] == "H2" and "mvp_interpret" not in c, (d, c)


# ---------------------------------------------------------------- mvp49 (review): the line, the open question, the grade
def test_no_line_that_goes_out_says_in_time_when_both_tries_end_with_no_answer(smart):
    from mvp import brainwire as BW
    from mvp.brain import provider as P
    out, _c, d = send(smart, OCT_Q, [P.ProviderError("down"), P.ProviderError("down")])
    assert BW.LINE in out and "in time" not in out and d.get("line"), (out, d)
    assert BW.settle(smart["bot"], {"handle": H}, {"answer": {"lead": "x"}, "lead_source": "plain"},
                     type("T", (), {"results": []})(), "plain") is None


def test_a_first_try_that_took_long_is_not_tried_again(smart, monkeypatch):
    from mvp import brainwire as BW
    from mvp.brain import provider as P
    monkeypatch.setattr(BW, "AGAIN_WITHIN_S", 0.0)
    _o, _c, d = send(smart, OCT_Q, [P.ProviderError("down")])
    assert not (d.get("rec") or {}).get("tried_again_after"), d


def test_a_plain_question_is_not_taken_early_while_the_older_bot_has_something_open(smart, monkeypatch):
    from mvp import brainwire as BW
    bot = smart["bot"]
    monkeypatch.setattr(bot, "_live_pending", lambda h, now: {"kind": "confirm"})
    person = bot.store.person(H)
    bot._tl.brain_tried = False
    assert BW.not_eligible(bot, person, bot.clock()) == "open"
    assert BW.at_early(bot, person, "which watercolor lessons are in my saves", bot.clock()) is None


def test_the_grading_request_is_sent_at_low_effort_on_a_copy_with_its_own_short_deadline():
    from mvp.brain import links as LK

    class Prov:
        effort = "medium"

        def send(self, system, tools, messages, max_tokens=None, timeout=None):
            seen.append((self.effort, timeout))
            raise RuntimeError("slow")
    seen, p = [], Prov()
    assert LK.grade(p, "x", ["q"], [({"title": "a"}, {"ref": "r1.items[0]", "score": 1.0})]) == (None, None)
    assert seen == [("low", LK.GRADE_SECONDS), ("low", LK.GRADE_AGAIN_SECONDS)] and p.effort == "medium"
    assert LK.GRADE_SECONDS + LK.GRADE_AGAIN_SECONDS <= 20


# ---------------------------------------------------------------- mvp50: the size of the ask; the page's count
def test_the_size_the_model_gives_the_ask_sets_how_many_links_and_the_least_grade():
    from mvp.brain import links as LK
    cands = [({"ref": f"r1.items[{i}]"}, {"ref": f"r1.items[{i}]", "item_id": f"i{i}", "score": 1 - i / 100})
             for i in range(80)]
    twos = [2] * 80
    assert [len(LK.pick_graded(cands, twos, expect=e)) for e in ("one", "few", "some", "many", None, "odd")] == \
        [3, 10, 30, 60, 30, 30]
    g = [3, 2, 2, 1] + [0] * 76
    assert [p["grade"] for p in LK.pick_graded(cands, g, expect="one")] == [3]          # only the 3s where there are any
    assert [p["grade"] for p in LK.pick_graded(cands, g, expect="many")] == [3, 2, 2]   # broad never lets a 1 in
    assert [p["grade"] for p in LK.pick_graded(cands, [0, 2, 1] + [0] * 77, expect="one")] == [2]
    assert len(LK.pick_graded(cands, twos, most=5, expect="many")) == 5
    assert set(LK.JUDGE_TOOL["input_schema"]["properties"]["expect"]["enum"]) == set(LK.EXPECT)
    assert list(LK.GRADE_TOOL["input_schema"]["properties"]) == ["grades"]      # the grader decides no size


def test_the_wired_links_answer_records_the_size_the_model_gave(smart):
    from mvp import brainwire as BW
    backend(smart)
    BW.set_links(smart["bot"], H, True)
    r1 = [tu("search", {"query": "watercolor portrait lesson", "limit": 6})]

    def grades(messages):
        n = messages[0]["content"].count('{"n":')
        return [tu("grade_links", {"grades": [3] * n})]
    smart["bot"].brain_judge = _Judge("one", False)
    _o, _c, d = send(smart, SAVES_Q, [r1, grades], ASK)
    lk = d["rec"]["links"]
    assert lk["graded"]["expect"] == "one" and lk["graded"]["most"] == 3 and 1 <= len(lk["shown"]) <= 3, lk
    assert any(x.startswith("Links: ") and '"one"' in x for x in BW.timing_lines(d["rec"], debug=True))


def test_the_wait_before_the_chat_core_is_a_line_of_its_own_and_thinking_starts_with_the_request():
    from mvp.channels.web import LEAD_WORDS, lead_step
    assert lead_step([], 0.0, 9.0) == [{"text": LEAD_WORDS, "seconds": 9}]            # nothing asked of the model yet
    assert lead_step([{"text": "Thinking", "seconds": 1}], 0.0, 7.2) == [
        {"text": LEAD_WORDS, "seconds": 7}, {"text": "Thinking", "seconds": 1}]       # 6 s shown, and not as thinking
    assert lead_step([{"text": "Thinking", "seconds": 3}], 0.0, 3.4) == [{"text": "Thinking", "seconds": 3}]
    assert lead_step([{"text": "Searching", "seconds": 3}], None, 3.4) == [{"text": "Searching", "seconds": 3}]
    assert LEAD_WORDS != "Thinking"


def test_the_pages_clock_starts_with_each_turn_and_never_runs_on_from_the_last_one(smart, monkeypatch):
    from types import SimpleNamespace as NS
    from mvp.channels import web as W
    ch = W.WebChannel(serve=False)
    ch.attach(smart["bot"])
    t = [100.0]
    monkeypatch.setattr(W.time, "monotonic", lambda: t[0])
    ch.post_message(H, "which watercolor lessons are in my saves")
    t[0] = 106.0
    ch.post_message(H, "and the ones about skies")          # sent while the first is in hand
    assert ch.since[H] == 100.0
    ch.step(H, "Searching")
    t[0] = 107.0
    steps = ch.state(H)["steps"]
    assert steps[0] == {"text": W.LEAD_WORDS, "seconds": 7} and steps[1]["text"] == "Searching", steps
    ch.done(NS(handle=H))                                   # the second message's turn starts now, not at 100
    assert ch.since[H] == 107.0
    ch.done(NS(handle=H))
    assert H not in ch.since and ch.state(H)["steps"] == []


def test_a_grading_that_did_not_stand_says_why_in_codes_words(smart):
    from mvp import brainwire as BW
    from mvp.brain import links as LK
    backend(smart)
    BW.set_links(smart["bot"], H, True)
    r1 = [tu("search", {"query": "watercolor portrait lesson", "limit": 6})]
    _o, _c, d = send(smart, SAVES_Q, [r1, [tu("grade_links", {"grades": [3]})]], ASK)
    lk = d["rec"]["links"]
    assert lk["graded"] is None and "1 grades came back for" in lk["grade_failed"]["why"], lk
    assert any("did not stand" in x for x in BW.timing_lines(d["rec"], debug=True))
    why = []

    class Down:
        def send(self, *a, **k):
            raise TimeoutError("secret words never shown")
    assert LK.grade(Down(), "x", ["q"], [({"title": "a"}, {"ref": "r1.items[0]"})], why=why) == (None, None)
    assert why == ["the request failed (TimeoutError)"] * 2


def test_a_links_only_search_keeps_every_row_it_asked_for_past_the_size_cut():
    from mvp.brain import results as R
    rows = [{"ref": f"r1.items[{i}]", "item_id": f"i{i}", "title": "A made-up title of some length " * 3,
             "channel": "Paper Tide", "why_matched": "words " * 30} for i in range(50)]
    cut = {"kind": "search", "items": [dict(r) for r in rows]}
    assert len(R.envelope("r1", "search", {}, cut, keep="items")["sheet"]["items"]) < 50      # the model's own read
    from mvp.brain import tools as T
    whole = {"kind": "search", "items": [dict(r) for r in rows]}
    env = R.envelope("r1", "search", {}, whole, keep="items", chars=T.LINKS_CHARS)
    assert len(env["sheet"]["items"]) == 50 and not env["meta"]["truncated"]


class _Judge:
    """The small model's fake: answers judge_ask with what it was made with (None: the request fails)."""
    def __init__(self, expect, single, outside="none"):
        self.expect, self.single, self.outside, self.sent = expect, single, outside, []

    def send(self, system, tools, messages, max_tokens=None, timeout=None):
        from types import SimpleNamespace as NS
        from mvp.brain import links as LK
        assert system == LK.JUDGE_SYSTEM and [t["name"] for t in tools] == ["judge_ask"]
        self.sent.append(messages[0]["content"])
        if self.expect is None:
            raise TimeoutError("down")
        return NS(cost_usd=0.0002, tool_uses=lambda: [{"name": "judge_ask",
                                                       "input": {"expect": self.expect, "single": self.single,
                                                                 "outside": self.outside}}])


# ---------------------------------------------------------------- mvp52: parts, asked again, the size by what was found
class _Grader:
    """Grades by the part's length; the first reply for a part of `short` items is one grade short."""
    def __init__(self, short=None, expect="few"):
        self.short, self.expect, self.sent = short, expect, []

    def send(self, system, tools, messages, max_tokens=None, timeout=None):
        from types import SimpleNamespace as NS
        n = messages[0]["content"].count('{"n":')
        self.sent.append(n)
        k = n - 1 if n == self.short and self.sent.count(n) == 1 else n
        return NS(cost_usd=0.001, tool_uses=lambda: [{"name": "grade_links",
                                                      "input": {"grades": [2] * k, "expect": self.expect}}])


def _cands(n):
    return [({"title": f"t{i}"}, {"ref": f"r1.items[{i}]", "item_id": f"i{i}", "score": 1 - i / 1000}) for i in range(n)]


def test_a_hundred_items_are_graded_in_two_parts_and_a_part_that_came_back_short_is_asked_again():
    from mvp.brain import links as LK
    g = _Grader(short=30)
    why, named = [], []
    grades, info = LK.grade(g, "x", ["q"], _cands(80), why=why, setup=lambda: named.append(1))
    assert grades == [2] * 80 and sorted(g.sent) == [30, 30, 50] and len(named) == 2
    assert info == {"cost_usd": 0.003, "requests": 3, "asked_again": 1}
    assert why == ["29 grades came back for 30 items"]


def test_the_size_moves_up_with_what_was_found_and_a_single_item_the_model_names_stays_at_three():
    from types import SimpleNamespace as NS
    from mvp.brain import links as LK
    assert LK.size_of("few", [2] * 10) == "few"
    assert LK.size_of("few", [3] * 11 + [0] * 50) == "some"      # more good ones than shown
    assert LK.size_of("some", [2] * 31) == "many"
    assert LK.size_of("many", [2] * 99) == "many"
    assert LK.size_of("some", [1] * 99) == "some"                # fair ones move nothing
    assert LK.size_of(None, [2]) == "some"                       # never moved down
    assert LK.size_of("many", [3] * 40, one=True) == "one"       # the model said one item is meant: no step up
    assert LK.size_of("one", [3] * 9) == "one"
    # the model judges it, in the grading request: no rule of code's reads the message
    assert not hasattr(LK, "_THE_ONE") and "single" in LK.JUDGE_TOOL["input_schema"]["properties"]
    assert LK.GRADE_PROMPT == "links_grade_v6" and "that one" in LK.JUDGE_SYSTEM and "<intent>" in LK.GRADE_SYSTEM
    assert LK.single({"single": True}) and not LK.single({"single": "yes"}) and not LK.single(None)
    assert NS


def test_the_models_word_that_one_item_is_meant_reaches_the_wired_answer(smart):
    from mvp import brainwire as BW
    from mvp.brain import links as LK
    backend(smart)
    BW.set_links(smart["bot"], H, True)
    r1 = [tu("search", {"query": "watercolor portrait lesson", "limit": 6})]

    def grades(messages):
        n = messages[0]["content"].count('{"n":')
        seen.append(messages[0]["content"])
        return [tu("grade_links", {"grades": [3] * n})]
    seen = []
    smart["bot"].brain_judge = judge = _Judge("some", True)
    _o, _c, d = send(smart, SAVES_Q, [r1, grades], ASK)
    g = d["rec"]["links"]["graded"]
    assert g["single"] and g["size"] == "one" and g["most"] == 3 and len(d["rec"]["links"]["shown"]) <= 3, g
    # the judge read the message alone, on its own provider; the grader was told its word and asked for grades only
    assert len(judge.sent) == 1 and "<items>" not in judge.sent[0] and SAVES_Q in judge.sent[0]
    assert "<intent>one particular video</intent>" in seen[0] and g["judge"]["answered"]
    assert g["judge"]["model"] == LK.JUDGE_MODEL_DEFAULT == "claude-haiku-5-5"
    assert any("after a single item" in x for x in BW.timing_lines(d["rec"], debug=True))


def test_with_no_word_from_the_judge_the_links_go_out_at_the_default_size_and_the_debug_line_says_so(smart):
    from mvp import brainwire as BW
    from mvp.brain import links as LK
    backend(smart)
    BW.set_links(smart["bot"], H, True)
    r1 = [tu("search", {"query": "watercolor portrait lesson", "limit": 6})]

    def grades(messages):
        assert "<intent>videos of a kind</intent>" in messages[0]["content"], messages[0]["content"][:300]
        return [tu("grade_links", {"grades": [3] * messages[0]["content"].count('{"n":')})]
    smart["bot"].brain_judge = _Judge(None, None)
    _o, _c, d = send(smart, SAVES_Q, [r1, grades], ASK)
    g = d["rec"]["links"]["graded"]
    assert g, d["rec"]["links"]["grade_failed"]
    assert g["expect"] is None and g["size"] == "some" and not g["single"] and not g["judge"]["answered"], g
    assert any("gave no answer" in x for x in BW.timing_lines(d["rec"], debug=True))
    # a reply that is not the form is no verdict; single makes the size one
    bad = type("P", (), {"send": lambda self, *a, **k: type("R", (), {"tool_uses": lambda s: [
        {"name": "judge_ask", "input": {"expect": "lots", "single": False}}]})()})()
    assert LK.judge(bad, "x") is None and LK.judge(None, "x") is None
    assert LK.judge(_Judge("many", True), "x") == {"expect": "one", "single": True, "outside": "none",
                                                   "cost_usd": 0.0002}
    smart["bot"].brain_judge = None
    assert BW.judge_provider(smart["bot"]) is None      # a fake chat model: no judge is made beside it


# ---------------------------------------------------------------- mvp55: outside finds as links; follow-ups
def _outside(monkeypatch, smart, n=3):
    from mvp.brain import outsideweb as OW
    send(smart, "allow web search")
    asked = []

    def youtube(store, h, q, limit, http=None, now=None, opts=None):
        asked.append((q, limit))
        return {"status": "ok", "rows": [{"title": f"Loose watercolor skies {i}", "channel": "Paper Tide",
                                          "video_id": f"vidAAAAAAA{i}", "minutes": 9.0, "views": 80000, "likes": 4000}
                                         for i in range(n)]}
    monkeypatch.setattr(OW, "youtube", youtube)
    return asked


def _all_good(messages):
    return [tu("grade_links", {"grades": [3] * messages[0]["content"].count('{"n":')})]


def test_links_only_shows_new_finds_from_outside_when_the_judge_says_all(smart, monkeypatch):
    from mvp import brainwire as BW
    from mvp.brain import links as LK
    from mvp.brain import outsideweb as OW
    backend(smart)
    asked = _outside(monkeypatch, smart)
    BW.set_links(smart["bot"], H, True)
    metas = []
    smart["ch"].send_meta = lambda h, meta: metas.append(meta)
    smart["bot"].brain_judge = _Judge("some", False, "all")
    r1 = [tu("search", {"query": "watercolor portrait lesson", "limit": 6}),
          tu("outside_search", {"query": "loose watercolor skies", "limit": 3})]
    out, _c, d = send(smart, "new watercolor videos from outside my feed", [r1, _all_good], ASK)
    lk = d["rec"]["links"]
    assert d["decision"] == "sent" and lk["outside"] == "all" and lk["outside_shown"] == len(lk["shown"]) == 3, lk
    assert all(p["outside"] for p in lk["ranked"])                       # their own rows are left out under "all"
    assert out.count("https://www.youtube.com/watch?v=vidAAAAAAA") == 3 and "Loose watercolor skies" in out
    assert out.startswith(LK.OUTSIDE_LEAD)                               # code's line: never cards alone
    assert asked[-1][1] == LK.OUTSIDE_LIMIT                              # this mode lets an outside search bring more
    assert {s["kind"] for s in metas[-1]["sources"]} == {"web"}
    assert "vidAAAAAAA1" in OW.shown(smart["bot"].store, H, smart["bot"].clock())   # not handed to them again
    assert any("outside their items: all (3 of the links are new finds)" in x
               for x in BW.timing_lines(d["rec"], debug=True))


def test_when_the_judge_asks_for_outside_finds_and_the_model_brought_none_code_asks_once_itself(smart, monkeypatch):
    from mvp import brainwire as BW
    backend(smart)
    asked = _outside(monkeypatch, smart)
    BW.set_links(smart["bot"], H, True)
    smart["bot"].brain_judge = _Judge("some", False, "all")
    r1 = [tu("search", {"query": "watercolor portrait lesson ideas for beginners at home", "limit": 6})]
    out, _c, d = send(smart, "channels like the ones i watch, from outside my feed", [r1, _all_good], ASK)
    assert asked and asked[-1][0] == "watercolor portrait lesson ideas for beginners", asked   # six words of the search
    assert d["rec"]["links"]["outside_shown"] == 3 and "youtube.com/watch?v=vidAAAAAAA" in out, d["rec"]["links"]
    # with "none" from the judge nothing is asked outside and only their own items show
    asked.clear()
    smart["bot"].brain_judge = _Judge("some", False, "none")
    out, _c, d = send(smart, "any watercolor ideas in my saved items?", [r1, _all_good], ASK)
    assert not asked and d["rec"]["links"]["outside_shown"] == 0 and "youtube.com/watch?v=vid" not in out


def test_an_ask_for_outside_finds_with_the_switch_off_shows_their_own_and_says_how_to_turn_it_on(smart):
    from mvp import brainwire as BW
    from mvp.brain import links as LK
    backend(smart)
    BW.set_links(smart["bot"], H, True)
    smart["bot"].brain_judge = _Judge("some", False, "all")
    r1 = [tu("search", {"query": "watercolor portrait lesson", "limit": 6})]
    out, _c, d = send(smart, "new watercolor videos from outside my feed", [r1, _all_good], ASK)
    assert d["decision"] == "sent" and LK.OUTSIDE_OFF_LINE in out and d["rec"]["links"]["shown"], out


def test_a_follow_up_is_judged_and_graded_with_what_they_asked_just_before(smart):
    from mvp import brainwire as BW
    backend(smart)
    BW.set_links(smart["bot"], H, True)
    smart["bot"].brain_judge = judge = _Judge("some", False)
    r1 = [tu("search", {"query": "watercolor portrait lesson", "limit": 6})]
    seen = []

    def grades(messages):
        seen.append(messages[0]["content"])
        return _all_good(messages)
    send(smart, SAVES_Q, [r1, grades], ASK)
    assert "<earlier>" not in judge.sent[-1] and "<earlier>" not in seen[-1]
    send(smart, "what about similar ones from last month", [r1, grades], ASK)
    for text in (judge.sent[-1], seen[-1]):
        assert "<earlier>\n" + SAVES_Q + "\n</earlier>" in text and "similar ones" in text, text[:300]


def test_the_judges_word_on_outside_only_ever_narrows_to_a_side_that_has_rows():
    from mvp.brain import links as LK
    own = ({"item_id": "i1", "ref": "r1.items[0]"}, 0.0)
    new = ({"outside": True, "video_id": "vidAAAAAAA1", "ref": "r2.items[0]"}, 0.0)
    assert LK.keep_side([own, new], "all") == [new] and LK.keep_side([own, new], "none") == [own]
    assert LK.keep_side([own, new], "some") == [own, new]
    assert LK.keep_side([own], "all") == [own] and LK.keep_side([new], "none") == [new]     # never emptied
    assert LK.key(new[0]) == "out:vidAAAAAAA1" and LK.key(own[0]) == "i1" and LK.key({"title": "x"}) is None
    assert LK.outside(None) == "none" and LK.outside({"outside": "lots"}) == "none"
    assert "outside_search" in LK.NOTE and "conversation" in LK.NOTE
    assert set(LK.JUDGE_TOOL["input_schema"]["properties"]["outside"]["enum"]) == set(LK.OUTSIDE)


def test_links_only_ends_after_a_third_round_of_calls_that_brought_nothing(smart):
    from mvp import brainwire as BW
    backend(smart)
    BW.set_links(smart["bot"], H, True)
    smart["bot"].brain_judge = _Judge("some", False, "none")
    o = [tu("outside_search", {"query": "watercolor skies", "limit": 3})]      # not switched on: each call is refused
    out, _c, d = send(smart, SAVES_Q, [o, o, o, _all_good, o], ASK)
    assert "links_stop" in d["rec"]["events"] and requests_sent(smart["bot"]) == 4, d["rec"]["events"]
    assert d["decision"] == "sent" and d["rec"]["links"]["shown"]             # code's own search still found theirs
    assert any("did not run" in x for x in BW.timing_lines(d["rec"], debug=True))


# ---------------------------------------------------------------- mvp56: taken once; a limit over five; the retry
def test_a_reply_the_channel_gave_no_reference_for_is_still_the_chat_cores_and_the_older_bot_is_not_asked(
        smart, monkeypatch):
    from mvp import brainwire as BW
    backend(smart)
    _outside(monkeypatch, smart)
    BW.set_links(smart["bot"], H, True)
    smart["bot"].brain_judge = _Judge("some", False, "all")
    real = smart["bot"].send
    monkeypatch.setattr(smart["bot"], "send", lambda h, text, run_id=None: (real(h, text, run_id), None)[1])
    r1 = [tu("outside_search", {"query": "loose watercolor skies", "limit": 3})]

    def boom(u):
        raise AssertionError("the older bot was asked as well")
    out, c, d = send(smart, "which new watercolor videos are there outside my feed", [r1, _all_good], boom)
    assert d["decision"] == "sent" and "mvp_interpret" not in c and "vidAAAAAAA" in out, (d, c)


def test_an_outside_search_may_ask_for_fifteen_rows_and_more_than_that_runs_with_fifteen():
    from mvp.brain import tools as T
    assert T.OutsideSearchArgs(query="loose skies", limit=10).limit == 10 and \
        T.OutsideSearchArgs(query="loose skies", limit=40).limit == 15
    assert T.OutsideSearchArgs(query="loose skies", limit=2).limit == 2
    import pytest
    with pytest.raises(Exception):
        T.OutsideSearchArgs(query="loose skies", limit=0)


def test_a_first_try_whose_sentences_failed_the_check_is_tried_again_only_when_it_was_quick(smart, monkeypatch):
    from mvp import brainwire as BW
    backend(smart)
    monkeypatch.setattr(BW, "AGAIN_PLAIN_S", 0.0)
    r1 = [tu("search", {"query": "watercolor portrait lesson", "limit": 6})]
    bad = [ga("You saved 99[r1.items[0].when] of these.")]
    out, _c, d = send(smart, SAVES_Q, [r1, bad, bad, r1, bad, bad], ASK)
    assert not d["rec"].get("tried_again_after") and d["decision"] == "sent" and "couldn't" not in out, d
    assert any(x.startswith("Refused by the last check: ") for x in BW.timing_lines(d["rec"], debug=True))
    assert "web_search" in __import__("mvp.brain.links", fromlist=["x"]).NOTE


def test_a_wide_outside_search_reads_fifty_and_may_keep_two_videos_of_a_channel():
    from mvp import brainwire as BW
    from mvp.brain import outsideweb as OW
    rows = [{"title": f"Loose watercolor skies part {i}", "channel": "Paper Tide" if i < 3 else f"Ch {i}",
             "video_id": f"vidAAAAAAA{i}", "duration_s": 600, "views": 50000, "likes": 2000} for i in range(6)]
    assert [v["channel"] for v in OW.pick(rows, "watercolor skies")].count("Paper Tide") == 1
    assert [v["channel"] for v in OW.pick(rows, "watercolor skies", per_channel=2)].count("Paper Tide") == 2
    assert OW.FETCH == 50 and OW.PER_CHANNEL_WIDE == 2
    # the debug line names the private topic a refused part fell under, never the word
    assert BW._reason_words({"code": "sensitive"}, {"text": "A channel about investing basics."}) == \
        'sensitive: a word of the private topic "money"'
    assert BW._reason_words("uncited_number", {"text": "x"}) == "uncited_number"
