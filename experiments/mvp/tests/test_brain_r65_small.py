"""mvp65a (DESIGN 37.3z4; step 3 of the 2 Dec plan): the small models in one list. The move changes no prompt, no
form, no deadline and no fake; a request of the judge or of the taste writer now carries its own prompt version on
the ledger. Everything here is made up; no request leaves the tests."""
import hashlib
import json
import os
import sys
from types import SimpleNamespace as NS

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402


def _h(x):
    return hashlib.sha256((x if isinstance(x, str) else json.dumps(x, sort_keys=True)).encode()).hexdigest()[:16]


# name: (prompt version, purpose, form, seconds, max_tokens, hash of the system text, hash of the form) as they
# were before the move (4a862fd). A change here is a new prompt version, with its eval before and after.
PINS = {
    "links_judge": ("links_judge_v2", "mvp_links_judge", "judge_ask", 6.0, 600, "5cac1f6588d6db87", "8b55f172d20decfb"),
    "links_grade": ("links_grade_v6", "brain", "grade_links", 10.0, 1500, "5870a00dc5172a6c", "4437fa7da771b073"),
    "taste_writer": ("taste_v2", "mvp_taste", "taste_profile", 12.0, 700, "581519842c2b92eb", "0e1d8d34cba0b583"),
    "taste_hint": ("taste_hint_v1", "mvp_taste_hint", "taste_hint", 4.0, 300, "7ff092b7f623b961", "a86bba00aaedc1d9"),
    "privacy_sentence": ("privacy_sentence_v1", "mvp_privacy_sentence", "privacy_sentence", 4.0, 400,
                         "f47bb709e669416c", "4b0d7cc8a3c8af16"),
    "privacy_read": ("privacy_read_v1", "mvp_privacy_read", "privacy_read", 20.0, 1300, "66d02b940e7bc08b",
                     "3af0ac5b4d77fbd6"),
    # new with mvp65b: pinned from its first version on
    "message_reader": ("message_reader_v1", "mvp_reader", "read_message", 5.0, 1200, "7d4f5e5496930672", "5be044553cd27aa4"),
    # new with mvp66
    "never_mention": ("never_mention_v1", "mvp_never_mention", "never_mention", 4.0, 600, "b85d67dc466936c2", "8366c80e51ed208f"),
    # new with mvp69: the reader's second prompt, used only while MVP_READER_FIRST=1
    "message_reader_first": ("message_reader_v2", "mvp_reader", "read_message", 5.0, 1200, "c87580feebff3003", "c466bf04ad8de9d8"),
}


def test_every_entry_is_as_it_was_before_the_move():
    from mvp.brain import small as SM
    got = {e.name: (e.prompt, e.purpose, e.form, e.seconds, e.max_tokens, _h(e.system), _h(e.tool))
           for e in SM.entries() if e.name in PINS}
    assert got == PINS
    assert _h(SM.get("links_grade").extra["taste"]) == "a5cb46e12001cac5"


def test_each_entry_names_what_the_plan_asks_for():
    from mvp.brain import small as SM
    names = [e.name for e in SM.entries()]
    assert set(PINS) <= set(names) and len(names) == len(set(names))
    for e in SM.entries():
        assert e.prompt and e.form and e.purpose and e.seconds > 0 and e.max_tokens > 0 and e.does
        assert e.cap.per_message or e.cap.per_run_usd or e.cap.note        # each says what bounds it
        assert e.tool["input_schema"]["additionalProperties"] is False       # a closed form
        assert e.eval_set is None or "evalset/" in e.eval_set
        if e.eval_set:
            assert os.path.exists(os.path.join(os.path.dirname(HERE), e.eval_set.split(" ")[0].rstrip(",")))
    assert len(SM.table()) == len(names) + 1


def test_the_models_follow_the_settings_they_followed(monkeypatch):
    from mvp.brain import small as SM
    monkeypatch.delenv("MVP_LINKS_JUDGE_MODEL", raising=False)
    monkeypatch.delenv("MVP_PRIVACY_MODEL", raising=False)
    assert {SM.get(n).model() for n in ("links_judge", "taste_writer", "taste_hint", "privacy_sentence",
                                        "privacy_read", "message_reader")} == {"claude-haiku-5-5"}
    monkeypatch.setenv("MVP_LINKS_JUDGE_MODEL", "judge-x")
    monkeypatch.setenv("MVP_PRIVACY_MODEL", "privacy-x")
    assert [SM.get(n).model() for n in ("links_judge", "taste_writer", "taste_hint")] == ["judge-x"] * 3
    assert [SM.get(n).model() for n in ("privacy_sentence", "privacy_read")] == ["privacy-x"] * 2


def test_ask_sends_the_entrys_text_and_form_and_reads_only_its_form():
    from mvp.brain import small as SM
    e, sent = SM.get("links_judge"), []

    def send(system, tools, messages, max_tokens=None, timeout=None):
        sent.append((system, tools, messages, max_tokens, timeout))
        return NS(cost_usd=0.002, tool_uses=lambda: [{"name": "other", "input": {"x": 1}},
                                                      {"name": "judge_ask", "input": {"expect": "few"}}])
    got, r = SM.ask(e, NS(send=send), "<message>\nmade up\n</message>")
    assert got == {"expect": "few"} and SM.cost_of(r) == 0.002
    assert sent == [(e.system, [e.tool], [{"role": "user", "content": "<message>\nmade up\n</message>"}], 600, 6.0)]
    none, _ = SM.ask(e, NS(send=lambda *a, **k: NS(tool_uses=lambda: [{"name": "other", "input": {}}])), "x", timeout=1)
    assert none is None


def test_the_fakes_stand_where_they_stood(smart, monkeypatch):
    from mvp import brainwire as BW
    bot = smart["bot"]
    made = []
    monkeypatch.setattr(BW, "small_provider", lambda prompt, purpose, model=None: made.append((prompt, purpose, model))
                        or NS(prompt_version=prompt, purpose=purpose, model=model))
    monkeypatch.setattr(BW, "_PROV", {"p": None})
    keep = {a: getattr(bot, a, None) for a in ("brain_provider", "brain_judge", "brain_privacy", "brain_taste")}
    try:
        # a fake of the chat model and no fake of a small one: no small model at all (its script is the turn's own)
        bot.brain_provider, bot.brain_judge, bot.brain_privacy, bot.brain_taste = object(), None, None, None
        assert BW.judge_provider(bot) is None and BW.privacy_provider(bot) is None
        assert BW.taste_provider(bot) is None and BW.taste_provider(bot, "taste_hint") is None and not made
        # each fake stands for its own entry, before anything else is looked at
        j, p, t = object(), object(), object()
        bot.brain_judge, bot.brain_privacy, bot.brain_taste = j, p, t
        assert (BW.judge_provider(bot), BW.privacy_provider(bot), BW.taste_provider(bot)) == (j, p, t)
        assert BW.taste_provider(bot, "taste_hint") is t
        # the judge's fake alone still stands for the taste writer where no chat fake is set (as before the move)
        bot.brain_provider, bot.brain_taste = None, None
        assert BW.taste_provider(bot) is j
        # no fake: one provider for each entry, made once, under the entry's own prompt version and purpose
        bot.brain_judge = bot.brain_privacy = None
        a, b = BW.judge_provider(bot), BW.judge_provider(bot)
        assert a is b and (a.prompt_version, a.purpose, a.model) == ("links_judge_v2", "mvp_links_judge", "claude-haiku-5-5")
        w, hnt, s = BW.taste_provider(bot), BW.taste_provider(bot, "taste_hint"), BW.privacy_provider(bot)
        assert (w.prompt_version, w.purpose) == ("taste_v2", "mvp_taste")
        assert (hnt.prompt_version, hnt.purpose) == ("taste_hint_v1", "mvp_taste_hint")
        assert (s.prompt_version, s.purpose) == ("privacy_sentence_v1", "mvp_privacy_sentence")
        assert len(made) == 4
    finally:
        for a, v in keep.items():
            setattr(bot, a, v)


def test_one_gate_for_every_small_request(smart, monkeypatch):
    from mvp import brainwire as BW, config, llm
    bot = smart["bot"]
    assert BW.small_may(bot, H) and BW.taste_may_ask(bot, H)
    monkeypatch.setattr(llm, "spent_claude", lambda: config.CLAUDE_CAP_USD)      # no room under the Claude cap
    assert not BW.small_room() and not BW.small_may(bot, H) and not BW.taste_may_ask(bot, H)
    monkeypatch.setattr(llm, "spent_claude", lambda: 0.0)
    person = bot.store.person(H)
    monkeypatch.setattr(bot.store, "person", lambda h: dict(person, consent_version="v1"))   # no yes to Anthropic
    assert not BW.small_may(bot, H)
    assert BW.PRIVACY_ASKS == 8
