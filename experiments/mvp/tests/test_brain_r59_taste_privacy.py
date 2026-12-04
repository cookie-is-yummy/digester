"""mvp59 (DESIGN 37.3v): lines that are reviewed and age, a small model's hint for a normal answer, the person's
own page for both, and what they allow past the private-topic check. Every name and message here is made up."""
import os
import sys
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace as NS

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import OCT_Q, good, send, tu, wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r38_search import ASK, SAVES_Q, backend  # noqa: E402
from mvp.tests.test_brain_r58_taste import _Store, _card  # noqa: E402
from mvp.tests.test_slice2 import H  # noqa: E402

NOW = datetime(2026, 12, 1, 12, 0, tzinfo=timezone.utc)


class _Hinter:
    """The small model's fake for the hint: answers taste_hint with what it was made with."""
    def __init__(self, useful, hint=None):
        self.useful, self.hint, self.sent = useful, hint, []

    def send(self, system, tools, messages, max_tokens=None, timeout=None):
        from mvp.brain import taste as TS
        assert system == TS.HINT_SYSTEM and [t["name"] for t in tools] == ["taste_hint"]
        self.sent.append(messages[0]["content"])
        if self.useful is None:
            raise TimeoutError("down")
        return NS(cost_usd=0.0002, tool_uses=lambda: [{"name": "taste_hint",
                                                       "input": {"useful": self.useful, "hint": self.hint}}])


# ---------------------------------------------------------------- the lines are reviewed, dated and aged
def test_a_line_the_new_thumbs_back_is_dated_now_and_one_nothing_backs_for_long_goes():
    from mvp.brain import taste as TS
    st = _Store()
    for n in range(8):
        _card(st, n)
    first = NOW - timedelta(days=TS.LINE_DAYS - 5)
    TS.apply(st, H, {"toward": ["calm lessons", "long form talks"], "away": ["loud reels"]}, first)
    got = TS.load(st, H)
    assert got["seen"]["calm lessons"] == first.isoformat() and got["prompt"] == "taste_v2"
    # the next round: one line backed again, one kept with nothing new behind it, one reworded
    for n in range(20, 28):
        _card(st, n)
    got = TS.apply(st, H, {"toward": [{"line": "calm lessons", "supported": True},
                                      {"line": "long form talks", "supported": False}],
                           "away": [{"line": "loud reels with fast cuts", "supported": True}]}, NOW)
    assert got["seen"]["calm lessons"] == NOW.isoformat()
    assert got["seen"]["long form talks"] == first.isoformat()          # kept, but not made newer
    assert got["away"] == ["loud reels with fast cuts"] and "loud reels" not in got["seen"]
    # ten days on, nothing has backed the old line for LINE_DAYS: it goes; the backed one stays
    for n in range(40, 48):
        _card(st, n, at=NOW + timedelta(days=10))
    got = TS.apply(st, H, {"toward": [{"line": "calm lessons", "supported": False},
                                      {"line": "long form talks", "supported": False}],
                           "away": [{"line": "loud reels with fast cuts", "supported": False}]},
                   NOW + timedelta(days=10))
    assert got["toward"] == ["calm lessons"] and set(got["seen"]) == {"calm lessons", "loud reels with fast cuts"}
    assert "reviewed every time" in TS.SYSTEM and "leave it out when newer events go against it" in TS.SYSTEM


def test_lines_stored_before_this_round_are_still_read_and_the_page_shows_no_title():
    from mvp.brain import taste as TS
    st = _Store()
    st.set_state(TS.STATE.format(h=H), {"v": 1, "events": [], "toward": ["calm lessons"], "away": [], "new": 0,
                                        "written_at": "2026-12-01T09:00:00+00:00", "prompt": "taste_v1"})
    got = TS.load(st, H)
    assert got["toward"] == ["calm lessons"] and got["seen"] == {}
    _card(st, 1, title="Slow pour latte art lesson")
    d = TS.page_data(st, H)
    assert d["toward"] == [{"text": "calm lessons", "seen": "2026-12-01"}] and d["thumbs"] == 1
    assert "latte" not in str(d)
    TS.clear(st, H)
    assert TS.page_data(st, H)["thumbs"] == 0 and TS.page_data(st, H)["toward"] == []


# ---------------------------------------------------------------- the hint for a normal answer
def test_the_hint_is_cleaned_by_code_and_a_no_or_a_private_line_gives_none():
    from mvp.brain import taste as TS
    st = {"toward": ["calm lessons"], "away": ["loud reels"]}
    got = TS.hint(_Hinter(True, "Prefer the 3 calm, step by step lessons; see https://example.com <b>now</b>"),
                  "which lessons should i watch next", st)
    assert got["useful"] and "http" not in got["hint"] and "<" not in got["hint"] and "3" not in got["hint"]
    assert len(got["hint"]) <= TS.HINT_CHARS
    assert TS.hint(_Hinter(False, "Prefer calm lessons"), "how many did i watch", st)["hint"] is None
    assert TS.hint(_Hinter(True, "Prefer videos about paying off debt"), "what next", st)["hint"] is None
    assert TS.hint(_Hinter(None), "what next", st) is None
    assert TS.hint(_Hinter(True, "x"), "what next", {"toward": [], "away": []}) is None       # no lines: not asked
    assert "never state it as a fact about them" in TS.HINT_NOTE


def _lines(bot):
    from mvp.brain import taste as TS
    for n in range(8):
        TS.add(bot.store, H, NOW, "up", "card", "links", f"x{n}", title=f"Calm lesson number {n}")
    TS.apply(bot.store, H, {"toward": ["calm step by step lessons"], "away": ["loud highlight reels"]}, NOW)


def test_a_normal_answer_gets_the_hint_on_its_screen_as_data_and_the_check_never_reads_it(smart):
    from mvp import brainwire as BW
    from mvp.brain import taste as TS
    bot = smart["bot"]
    _lines(bot)
    bot.brain_taste = hinter = _Hinter(True, "Prefer calm step by step lessons over loud highlight reels")
    out, _c, d = send(smart, OCT_Q, good())
    assert d["decision"] == "sent", d
    first = bot.brain_provider.sent[0][2][0]["content"]
    assert '"showing_hint"' in first and "Prefer calm step by step lessons" in first and TS.HINT_NOTE in first
    assert len(hinter.sent) == 1 and OCT_Q in hinter.sent[0] and "calm step by step lessons" in hinter.sent[0]
    assert d["rec"]["taste_hint"] == {"prompt": TS.HINT_PROMPT, "answered": True, "useful": True,
                                      "seconds": d["rec"]["taste_hint"]["seconds"]}
    assert "Prefer calm" not in out                                       # code's reply holds none of it
    # the system prompt is the approved one, and the state kept for the next message holds no hint
    assert bot.brain_provider.sent[0][0] == BW.system_text()
    assert "showing_hint" not in str(bot.store.get_state(BW.STATE.format(h=H)))
    # the model said the lines do not bear on the message: nothing is put on the screen
    bot.brain_taste = _Hinter(False)
    smart["clock"][0] += timedelta(minutes=1)                             # a new message, not a second try
    out, _c, d = send(smart, OCT_Q, good())
    assert "showing_hint" not in bot.brain_provider.sent[0][2][0]["content"] and not d["rec"]["taste_hint"]["useful"]


def test_no_hint_is_asked_for_in_links_only_with_no_lines_or_with_the_switch_off(smart, monkeypatch):
    from mvp import brainwire as BW
    bot = smart["bot"]
    bot.brain_taste = hinter = _Hinter(True, "Prefer calm lessons")
    send(smart, OCT_Q, good())                                            # no lines yet
    assert hinter.sent == []
    _lines(bot)
    monkeypatch.setenv("MVP_TASTE_HINT", "0")
    send(smart, OCT_Q, good())
    assert hinter.sent == []
    monkeypatch.delenv("MVP_TASTE_HINT")
    backend(smart)
    BW.set_links(bot, H, True)
    r1 = [tu("search", {"query": "watercolor portrait lesson", "limit": 6})]
    send(smart, SAVES_Q, [r1, lambda m: [tu("grade_links", {"grades": [2] * m[0]["content"].count('{"n":')})]], ASK)
    assert hinter.sent == []


def test_the_turn_checks_the_verifiers_copy_of_the_screen_holds_no_hint(smart):
    from mvp import brainwire as BW
    bot = smart["bot"]
    _lines(bot)
    bot.brain_taste = _Hinter(True, "Prefer calm step by step lessons")
    seen = {}
    real = BW.BL.run_turn

    def spy(prov, turn, text, screen, **kw):
        seen["turn"], seen["screen"] = turn.screen, screen
        return real(prov, turn, text, screen, **kw)
    BW.BL.run_turn = spy
    try:
        send(smart, OCT_Q, good())
    finally:
        BW.BL.run_turn = real
    assert "showing_hint" in seen["screen"] and seen["turn"] and "showing_hint" not in seen["turn"]
    assert "Prefer calm" not in seen["turn"]


# ---------------------------------------------------------------- what they allow past the private-topic check
def _vturn(names=(), topics=(), sens=("Ledger Lane",), unlock=None):
    from mvp.brain import verify as V
    return V.Turn(message="what did i watch", unlock=unlock, sensitive_names=list(sens),
                  allowed=frozenset(topics), allowed_names=frozenset(n.lower() for n in names))


def test_with_nothing_allowed_the_check_is_as_before_and_an_allowed_name_or_topic_passes():
    from mvp.brain import verify as V
    named = "Ledger Lane posts a walkthrough every week."
    money = "The video covers investing basics and loans."
    faith = "It is about a church choir."
    assert V._sensitive(named, _vturn()) and V._sensitive(money, _vturn()) and V._sensitive(faith, _vturn())
    assert V._opened(_vturn()) is None and V._opened(_vturn(unlock="money")) == "money"   # the old value, unchanged
    assert not V._sensitive(named, _vturn(names=["ledger lane"]))
    assert V._sensitive(money, _vturn(names=["ledger lane"]))             # a name allows that name only
    assert not V._sensitive(money, _vturn(topics=["money"]))
    assert V._sensitive(faith, _vturn(topics=["money"]))                  # another topic still stops the sentence
    assert not V._sensitive(faith, _vturn(topics=["money", "religion"]))
    # a private word of no topic passes only under "other"
    other = "It follows someone who is genderqueer."
    assert V._sensitive(other, _vturn(topics=["money"]))
    assert not V._sensitive(other, _vturn(topics=["other", "sexuality"]))
    # a name whose own words are of an allowed topic passes with the topic
    assert not V._sensitive("Daily Investing Notes is one of them.",
                            _vturn(topics=["money"], sens=("Daily Investing Notes",)))


def test_every_word_of_the_final_list_passes_once_every_topic_is_allowed():
    import re
    from mvp import profile as P
    from mvp.brain import verify as V
    every = frozenset(["health", "relationships", "money", "religion", "politics", "sexuality", "other"])
    words = set(re.findall(r"[a-z][a-z'-]{2,}", P.SENSITIVE.pattern))
    assert len(words) > 100
    assert [w for w in sorted(words) if P.sensitive(V._mask_unlocked("a video on " + w + " today", every))] == []


def test_their_choice_is_stored_as_given_reaches_the_check_and_goes_with_their_data(smart):
    from mvp import brainwire as BW
    from mvp.brain import verify as V
    bot = smart["bot"]
    assert BW.privacy_of(bot, H) == {"topics": [], "names": []}
    assert BW.set_privacy(bot, H, "money", []) is None and BW.set_privacy(bot, "nobody", [], []) is None
    got = BW.set_privacy(bot, H, ["money", "made up", 7], ["  Ledger   Lane ", 3, ""])
    assert got == {"topics": ["money"], "names": ["Ledger Lane"]} == BW.privacy_of(bot, H)
    seen = {}
    real = BW.BL.run_turn

    def spy(prov, turn, text, screen, **kw):
        seen["v"], seen["screen"] = V.Turn.of(turn), str(screen)
        return real(prov, turn, text, screen, **kw)
    BW.BL.run_turn = spy
    try:
        send(smart, OCT_Q, good())
    finally:
        BW.BL.run_turn = real
    assert seen["v"].allowed == frozenset(["money"]) and seen["v"].allowed_names == frozenset(["ledger lane"])
    assert "Ledger Lane" not in seen["screen"] and "allowed" not in seen["screen"]     # never on the model's screen
    bot.store.delete_person_data(H)
    assert bot.store.get_state(BW.PRIVACY.format(h=H)) is None


def test_the_pages_two_panels_read_and_write_through_the_server(smart):
    from mvp import brainwire as BW
    from mvp.brain import taste as TS
    from mvp.channels.web import WebChannel
    bot = smart["bot"]
    ch = WebChannel(serve=False)
    ch.attach(bot)
    ch.ready = True
    _lines(bot)
    d = ch.taste_page(H)
    assert [x["text"] for x in d["toward"]] == ["calm step by step lessons"] and d["thumbs"] == 8 and d["on"]
    assert ch.taste_page("nobody") is None and ch.taste_post({"handle": H}) is None
    bot.__dict__.setdefault("_taste_boxes", {})[H] = {"thread": NS(is_alive=lambda: True, join=lambda t: None)}
    assert ch.taste_post({"handle": H, "clear": True}) == {"ok": True}
    assert H not in bot._taste_boxes and TS.load(bot.store, H)["toward"] == [] and ch.taste_page(H)["thumbs"] == 0
    p = ch.privacy_page(H)
    assert [t["key"] for t in p["topics"]] == list(BW.PRIVACY_TOPICS) and not any(t["allowed"] for t in p["topics"])
    assert isinstance(p["names"], list)
    assert ch.privacy_post({"handle": H, "topics": ["health"], "names": []}) == {"ok": True}
    assert [t["key"] for t in ch.privacy_page(H)["topics"] if t["allowed"]] == ["health"]
    assert ch.privacy_post({"handle": H, "topics": "health"}) is None
    page = open(os.path.join(os.path.dirname(HERE), "channels", "chat_page.html")).read()
    assert "/api/taste" in page and "/api/privacy" in page and 'id="tab-t"' in page and 'id="tab-p"' in page


def test_a_tick_takes_the_private_reason_off_through_the_whole_check_and_says_what_it_does_not_do(smart):
    """The whole check, on a made-up library with a channel marked private: ticking it takes `sensitive` off the
    sentence that names it. Its items stay out of the tools' results, so a sentence that names it with no result
    behind it still fails as a name no result holds."""
    from mvp import brainwire as BW
    from mvp.brain import verify as V
    from mvp.tests.test_brain_r36_wire import OCT, TRUE_LEAD, TRUE_POINT, ga
    bot = smart["bot"]
    seen = {}
    real = BW.BL.run_turn

    def spy(prov, turn, text, screen, **kw):
        seen["v"] = V.Turn.of(turn)
        seen["rec"] = real(prov, turn, text, screen, **kw)
        return seen["rec"]
    BW.BL.run_turn = spy
    try:
        send(smart, OCT_Q, good())
        name = seen["v"].sensitive_names[0]
        extra = f"{name} is another channel about dating in the mix."

        def reasons():
            smart["clock"][0] += timedelta(minutes=2)
            script = [[tu("breakdown", OCT)]] + [[ga(TRUE_LEAD, [TRUE_POINT, extra])]] * 3
            send(smart, OCT_Q, script)
            out = [o for v in seen["rec"]["verdicts"] for o in v["outcomes"] if o["text"] == extra]
            return set(out[0]["reasons"])
        assert "sensitive" in reasons()
        BW.set_privacy(bot, H, ["relationships"], [name])
        got = reasons()
        assert "sensitive" not in got and got == {"unfound_name"}, got
        assert isinstance(V._opened(seen["v"]), frozenset)        # the sheet's own check got the set, and stood
    finally:
        BW.BL.run_turn = real


def test_a_new_line_no_thumb_backs_is_not_taken_and_a_hint_that_came_late_is_not_asked_for_twice(smart):
    from mvp import brainwire as BW
    from mvp.brain import taste as TS
    st = _Store()
    for n in range(8):
        _card(st, n)
    TS.apply(st, H, {"toward": ["calm lessons"], "away": []}, NOW)
    got = TS.apply(st, H, {"toward": [{"line": "calm lessons", "supported": False},
                                      {"line": "short clips with captions", "supported": False}], "away": []}, NOW)
    assert got["toward"] == ["calm lessons"]
    bot = smart["bot"]
    _lines(bot)
    bot.brain_taste = hinter = _Hinter(True, "Prefer calm step by step lessons")
    person = bot.store.person(H)
    box = BW.start_hint(bot, dict(person), "what next", [], NOW)
    again = BW.start_hint(bot, dict(person), "what next", [], NOW)
    assert again is box and box.get("again")
    line, rec = BW.hint_of(bot, H, "what next", again)
    assert line and len(hinter.sent) == 1 and rec["cost_usd"] == 0.0
    assert BW.start_hint(bot, dict(person), "what next", [], NOW + timedelta(minutes=1)) is not box


def test_the_privacy_panel_lists_each_topics_words_and_the_record_of_a_turn_holds_no_hint(smart):
    from mvp import brainwire as BW
    from mvp.channels.web import WebChannel
    bot = smart["bot"]
    ch = WebChannel(serve=False)
    ch.attach(bot)
    ch.ready = True
    p = {t["key"]: t for t in ch.privacy_page(H)["topics"]}
    assert "investing" in p["money"]["words"] and "church" in p["religion"]["words"] and p["other"]["words"] == []
    assert ch.privacy_page(H)["names"]                                    # the made-up library marks one channel
    _lines(bot)
    bot.brain_taste = _Hinter(True, "Prefer calm step by step lessons")
    _o, _c, d = send(smart, OCT_Q, good())
    assert d["rec"]["taste_hint"]["useful"] and "showing_hint" not in str(d["rec"]["screen"])
    assert "Prefer calm" not in str({k: v for k, v in d["rec"].items() if k != "requests"})[:200000]
    assert any("hint from their thumbs" in str(x) for x in BW.timing_lines(d["rec"], debug=True)) or \
        "the hint from their thumbs" in str(d["rec"])
