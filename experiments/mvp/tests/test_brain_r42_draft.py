"""mvp42: the live draft. The answer's words as the model writes them, shown on the page BEFORE code's check, marked
as a draft, behind a switch that is off unless asked. No test here calls a live provider."""
import json
import os
import sys
from types import SimpleNamespace as NS

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402
from mvp.tests.test_brain_r36_wire import OCT, OCT_Q, TRUE_LEAD, ga, send, tu, wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r28_speed import cl  # noqa: E402,F401

FORM = {"understood": "what they saved", "lead": 'You saved "Pasta "al dente" basics"[r1.items[0]] and '
        "12[r1.totals.items] more [=diff(r1.a, r1.b)].", "points": ["First one[r1.items[1]].", "Second, with é."],
        "items": [{"ref": "r1.items[0]"}]}


def test_a_form_cut_anywhere_reads_as_its_lead_and_points_without_markers():
    from mvp.brain import provider as P
    whole = json.dumps(FORM)
    assert P.draft_text(whole) == ('You saved "Pasta "al dente" basics" and 12 more.\n'
                                   "• First one.\n• Second, with é.")
    last = ""
    for n in range(len(whole) + 1):               # every cut: never raises, never shows a marker or an escape
        t = P.draft_text(whole[:n])
        assert "[" not in t and "\\" not in t and "r1." not in t, (n, t)
        last = t or last
    assert last == P.draft_text(whole)
    assert P.draft_text('{"understood": "the lead is') == "" and P.draft_text("") == ""
    assert len(P.draft_text(json.dumps({"lead": "word " * 3000}))) <= P.DRAFT_MAX


def ev(type_, **kw):
    return NS(type=type_, **kw)


def stream_of(name, text, size=7):
    yield ev("content_block_start", content_block=NS(type="thinking"))
    yield ev("content_block_delta", delta=NS(type="thinking_delta", thinking="lead: no"))
    yield ev("content_block_stop")
    yield ev("content_block_start", content_block=NS(type="tool_use", name=name))
    for i in range(0, len(text), size):
        yield ev("content_block_delta", delta=NS(type="input_json_delta", partial_json=text[i:i + size]))
    yield ev("content_block_stop")


def test_only_the_answer_forms_words_are_fed_and_a_second_form_starts_over():
    from mvp.brain import provider as P
    seen, clock = [], [0.0]

    def now():
        clock[0] += 1.0
        return clock[0]
    feed = P.DraftFeed(seen.append, now=now)
    for e in stream_of("search", json.dumps({"query": "the lead"})):
        feed.feed(e)
    assert seen == []                                           # a read tool's input is never a draft
    for e in stream_of("give_answer", json.dumps(FORM)):
        feed.feed(e)
    assert seen and seen[-1] == P.draft_text(json.dumps(FORM))
    assert all(a != b for a, b in zip(seen, seen[1:]))          # the same words are not sent twice
    for e in stream_of("give_answer", json.dumps({"lead": "Rewritten."})):
        feed.feed(e)
    assert seen[-1] == "Rewritten."
    feed.feed(NS())                                             # an event of no known shape is passed over


def test_the_request_asks_for_the_forms_input_as_written_only_for_a_draft():
    from mvp.brain import provider as P
    tools = [{"name": "search", "description": "d", "input_schema": {}},
             {"name": "give_answer", "description": "d", "input_schema": {}}]
    plain = P.tool_defs(tools, True, ("give_answer",))
    eager = P.tool_defs(tools, True, ("give_answer",), ("give_answer",))
    assert plain == [dict(tools[0], strict=True), tools[1]]                     # the request of before, byte for byte
    assert eager == [dict(tools[0], strict=True), dict(tools[1], eager_input_streaming=True)]
    assert P.tool_defs(tools, True, (), ("give_answer",))[1] == dict(tools[1], strict=True)   # never beside strict
    p = P.AnthropicProvider.__new__(P.AnthropicProvider)
    p.model, p.max_tokens, p.strict, p.loose, p.cache = "m", 100, True, ("give_answer",), False
    p.thinking, p.effort, p.stream, p.eager_ok = "adaptive", "low", True, True
    assert "eager_input_streaming" not in json.dumps(p.body("s", tools, []))
    assert p.body("s", tools, [], draft=True)["tools"][1]["eager_input_streaming"] is True
    p.eager_ok = False                                                          # refused once: not asked again
    assert p.body("s", tools, [], draft=True) == p.body("s", tools, [])
    p.eager_ok, p.stream = True, False
    assert p.body("s", tools, [], draft=True) == p.body("s", tools, [])


def test_the_switch_is_off_unless_asked_and_takes_only_true_or_false(smart):
    from mvp import brainwire as BW
    from mvp.channels.web import WebChannel
    bot = smart["bot"]
    ch = WebChannel(serve=False)
    ch.bot = bot
    assert BW.draft_on(bot) is False and ch.core_state(H)["draft"] is False
    assert BW.drafter(bot, H) is None
    assert not BW.set_draft(bot, "yes") and not BW.set_draft(bot, 1) and BW.draft_on(bot) is False
    assert BW.set_draft(bot, True) and ch.core_state(H)["draft"] is True
    assert BW.set_draft(bot, False) and ch.core_state(H)["draft"] is False


def test_a_draft_is_held_only_while_the_turn_is_in_hand_and_never_joins_the_thread(smart):
    from mvp.channels.web import WebChannel
    ch = WebChannel(serve=False)
    ch.bot = smart["bot"]
    ch.draft(H, "too early")
    assert H not in ch.drafts                                   # nothing in hand: nothing kept
    ch.busy[H] = 1
    ch.draft(H, "x" * 9000)
    assert len(ch.drafts[H]) == 4000
    ch.draft(H, "Half a sent")
    assert ch.drafts[H] == "Half a sent" and not ch.threads.get(H)
    ch.draft(H, None)
    assert H not in ch.drafts
    ch.draft(H, "again")
    ch.done(NS(handle=H))
    assert H not in ch.drafts


def test_the_turn_shows_its_draft_when_switched_on_then_clears_it_and_sends_the_checked_answer(smart):
    from mvp import brainwire as BW
    from mvp.brain import provider as P
    seen, steps = [], []
    smart["ch"].draft = lambda h, text: seen.append((h, text))
    smart["ch"].step = lambda h, words: steps.append(words)

    def answer(messages):
        fn = getattr(P._draft_tl, "fn", None)
        if fn is not None:
            fn("You saved")
            fn("You saved 3")
        return [ga(TRUE_LEAD)]
    out, _c, d = send(smart, OCT_Q, [[tu("breakdown", OCT)], answer])                   # off: no draft, the same answer
    assert d["decision"] == "sent" and [t for _h, t in seen if t] == [] and "Writing a draft" not in " ".join(steps)
    seen.clear()
    assert BW.set_draft(smart["bot"], True)
    out2, _c, d = send(smart, OCT_Q, [[tu("breakdown", OCT)], answer])
    assert d["decision"] == "sent" and out2 == out
    assert seen == [(H, "You saved"), (H, "You saved 3"), (H, None)]            # cleared before the answer goes out
    assert steps.count("Writing a draft, then checking it") == 1
    assert getattr(P._draft_tl, "fn", None) is None                             # nothing left for the next turn


def test_the_page_has_the_switch_and_marks_the_draft_as_unchecked():
    with open(os.path.join(os.path.dirname(HERE), "channels", "chat_page.html"), encoding="utf-8") as f:
        page = f.read()
    for part in ('id="draft"', "/api/draft", "Draft, not checked yet", "esc(s.draft)"):
        assert part in page, part


def form_sse(form):
    """A streamed answer whose one block is a give_answer call, its input in small pieces."""
    from mvp.tests.test_brain_r28_speed import USAGE
    text = json.dumps(form)
    evs = [{"type": "message_start", "message": {"id": "msg_fake", "type": "message", "role": "assistant",
            "model": "claude-haiku-5-5", "content": [], "stop_reason": None, "stop_sequence": None,
            "usage": dict(USAGE, output_tokens=1)}},
           {"type": "content_block_start", "index": 0, "content_block": {"type": "tool_use", "id": "toolu_1",
                                                                         "name": "give_answer", "input": {}}}]
    evs += [{"type": "content_block_delta", "index": 0, "delta": {"type": "input_json_delta",
                                                                  "partial_json": text[i:i + 9]}}
            for i in range(0, len(text), 9)]
    evs += [{"type": "content_block_stop", "index": 0},
            {"type": "message_delta", "delta": {"stop_reason": "tool_use", "stop_sequence": None},
             "usage": {"output_tokens": 42}}, {"type": "message_stop"}]

    def gen():
        for e in evs:
            yield f"event: {e['type']}\ndata: {json.dumps(e)}\n\n".encode()
    return gen


def test_a_streamed_request_hands_the_draft_to_the_turns_thread_and_a_refusal_of_the_field_is_sent_again_without_it(
        cl, monkeypatch):
    from mvp.tests.test_brain_r28_speed import MSGS, SYSTEM, TOOLS, provider
    P, prov, seen = provider(cl, monkeypatch, [{"sse": form_sse(FORM)}], stream=True)
    monkeypatch.setattr(P, "DRAFT_EVERY_S", 0.0)
    got = []
    P.set_draft(got.append)
    try:
        r = prov.send(SYSTEM, TOOLS, MSGS, timeout=10)
        assert r.tool_uses()[0]["input"] == FORM                # the form itself arrives whole, as before
        assert got and got[-1] == P.draft_text(json.dumps(FORM)) and len(got) > 2
        assert [t.get("eager_input_streaming") for t in seen[0]["body"]["tools"]] == [None, True]
        # the API says no to the request: once more without the field, and never asked again by this provider
        bad = {"status": 400, "json": {"type": "error", "error": {"type": "invalid_request_error", "message": "x"}}}
        P, prov, seen = provider(cl, monkeypatch, [bad, {"sse": form_sse(FORM)}, {"sse": form_sse(FORM)}], stream=True)
        got.clear()
        r = prov.send(SYSTEM, TOOLS, MSGS, timeout=10)
        assert r.tool_uses()[0]["input"] == FORM and got and prov.eager_ok is False
        assert ["eager_input_streaming" in json.dumps(x["body"]) for x in seen] == [True, False]
        prov.send(SYSTEM, TOOLS, MSGS, timeout=10)
        assert "eager_input_streaming" not in json.dumps(seen[2]["body"])
    finally:
        P.set_draft(None)
    # with no draft asked for, the request is the one of before
    P, prov, seen = provider(cl, monkeypatch, [{"sse": form_sse(FORM)}], stream=True)
    prov.send(SYSTEM, TOOLS, MSGS, timeout=10)
    assert "eager_input_streaming" not in json.dumps(seen[0]["body"])


# ---------------------------------------------------------------- mvp43: the items alone, and why outside found nothing
def test_an_ask_for_the_items_alone_goes_out_as_cards_with_no_sentence(smart):
    from mvp.tests.test_brain_r38_search import ASK, SAVES_Q, backend
    backend(smart)
    r1 = [tu("search", {"query": "watercolor ideas", "limit": 6})]
    form = P_().tool_use("give_answer", {"lead": "", "points": [], "items_only": True,
                                         "items": [{"ref": "r1.items[0]"}, {"ref": "r1.items[1]"}]})
    out, _c, d = send(smart, SAVES_Q, [r1, [form]], ASK)
    assert d["decision"] == "sent", d
    lines = [x for x in out.splitlines() if x.strip()]
    assert lines and all(x.startswith(("•", "http", "▶")) for x in lines), lines   # cards and their links only
    assert "Watercolor portrait lesson 1" in out
    # no pick is a row of a result: nothing would go out, so the form fails and code's fallback answers
    bad = P_().tool_use("give_answer", {"lead": "", "points": [], "items_only": True, "items": [{"ref": "r9.items[0]"}]})
    _out, _c, d = send(smart, SAVES_Q, [r1, [bad], [bad]], ASK)
    assert (smart["bot"]._tl.brain_last or {}).get("lead_source") != "model" or d["decision"] != "sent"


def P_():
    from mvp.brain import provider as P
    return P


@pytest.mark.parametrize("status,site,word", [
    ("off", "youtube", "not set up"), ("off", "instagram", "site youtube"), ("limit", "youtube", "used up"),
    ("error", "youtube", "failed"), ("none", "youtube", "other words")])
def test_an_outside_search_that_brings_nothing_says_why_and_what_to_do_next(brain, monkeypatch, status, site, word):
    from mvp import brainwire as BW
    from mvp.brain import tools as TL
    from mvp.tests.test_brain_tools import turn
    t = turn(brain, "anything new to try")
    t.outside = lambda s, q, limit, opts=None: {"status": status, "line": "why it stopped"}
    r = TL.call(t, "outside_search", {"query": "watercolor ideas", "site": site})
    assert r.get("is_error") and word in json.dumps(r), r
    notes = t.outside_notes
    assert len(notes) == 1 and notes[0]["status"] in BW.OUTSIDE_WHY and "watercolor" not in json.dumps(notes)
    t.outside = lambda s, q, limit, opts=None: {"status": "ok", "rows": [{"title": "A", "channel": "B",
                                                                           "video_id": "vidNEW00001"}]}
    TL.call(t, "outside_search", {"query": "watercolor skies tutorial"})
    assert t.outside_notes == []                                # a later search that worked: nothing to explain
    t.outside = lambda s, q, limit, opts=None: {"status": "limit", "line": "used up"}
    TL.call(t, "outside_search", {"query": "watercolor washes"})
    assert t.outside_notes == []                                # nor after it: the answer has the finds


def test_the_reason_reaches_the_page_under_the_answer_and_never_the_query(smart, monkeypatch):
    from mvp.brain import outsideweb as OW
    from mvp.tests.test_brain_r41_doc import NEW_FINDS
    from mvp.tests.test_brain_r38_search import backend
    backend(smart)
    send(smart, "allow web search")
    monkeypatch.setattr(OW, "youtube", lambda store, h, q, limit, http=None, now=None, opts=None: {
        "status": "limit", "line": "the day's outside searches are used up; none can be made until tomorrow"})
    metas = []
    smart["ch"].send_meta = lambda h, meta: metas.append(meta)
    r1 = [tu("search", {"query": "watercolor ideas", "limit": 6}),
          tu("outside_search", {"query": "loose watercolor skies tutorial", "limit": 1})]
    lead = 'You saved "Watercolor portrait lesson 1"[r1.items[0]] on 3 October 2026[r1.items[0].when].'
    _o, _c, d = send(smart, "find me new watercolor videos", [r1, [ga(lead)]], NEW_FINDS)
    assert d["decision"] == "sent", d
    assert metas and metas[-1]["outside_notes"] == ["Today's outside searches are used up."]


def test_the_one_switch_gives_more_outside_searches_a_turn_and_a_day_and_the_small_model_more_time(brain, monkeypatch):
    from mvp import brainwire as BW, config
    from mvp.brain import tools as TL
    from mvp.tests.test_brain_tools import turn
    assert config.outside_per_person() == 5 and BW.limits_of(BW.MODELS[0]) == (3, 7.0, 11.0, 15.0)
    monkeypatch.setenv("MVP_SMART", "1")
    monkeypatch.setenv("MVP_BRAIN_PROMPT", "brain_v9")   # written for the prompt before brain_v10
    assert config.outside_per_person() == 40 and BW.limits_of(BW.MODELS[0]) == (6, 20.0, 35.0, 50.0)
    monkeypatch.setenv("MVP_OUTSIDE_PER_PERSON", "12")
    assert config.outside_per_person() == 12
    t = turn(brain, "anything new to try")
    t.outside = lambda s, q, limit, opts=None: {"status": "none", "line": "nothing"}
    errs = [TL.call(t, "outside_search", {"query": f"watercolor idea {w}"}) for w in "abcde"]
    assert "at most 4" in json.dumps(errs[4]) and "at most" not in json.dumps(errs[3])


def test_the_page_draws_why_outside_found_nothing():
    with open(os.path.join(os.path.dirname(HERE), "channels", "chat_page.html"), encoding="utf-8") as f:
        assert "x.outside_notes" in f.read()
