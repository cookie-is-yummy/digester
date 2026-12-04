"""mvp60 (DESIGN 37.3w; A-027, Proposed): a small model, not a word list, says what is private. The list only picks
what is looked at. Every name, caption and message here is made up; no request leaves the tests."""
import json
import os
import shutil
import sys
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace as NS

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import OCT, OCT_Q, TRUE_LEAD, TRUE_POINT, ga, good, send, tu, wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402

NOW = datetime(2026, 12, 1, 12, 0, tzinfo=timezone.utc)


class _Reader:
    """The small model's fake for the batch job: `private(channel, caption)` decides; `short` drops one verdict
    from that many replies; `cost` is each reply's."""
    def __init__(self, private=lambda ch, c: True, short=0, cost=0.001, fail=False):
        self.private, self.short, self.cost, self.fail, self.sent = private, short, cost, fail, []

    def send(self, system, tools, messages, max_tokens=None, timeout=None):
        from mvp import privacyread as PR
        assert system == PR.SYSTEM and [t["name"] for t in tools] == ["privacy_read"]
        if self.fail:
            raise TimeoutError("down")
        rows = [json.loads(l) for l in messages[0]["content"].splitlines() if l.startswith("{")]
        self.sent.append(rows)
        out = [{"n": r["n"], "private": bool(self.private(r["channel"], r["caption"])),
                "topic": "relationships" if self.private(r["channel"], r["caption"]) else None} for r in rows]
        if self.short:
            self.short -= 1
            out = out[:-1]
        return NS(cost_usd=self.cost, tool_uses=lambda: [{"name": "privacy_read", "input": {"items": out}}])


class _Judge:
    """The small model's fake for one sentence: says `private` (True, False, or None for a failed request)."""
    def __init__(self, private):
        self.private, self.sent = private, []

    def send(self, system, tools, messages, max_tokens=None, timeout=None):
        from mvp import privacyread as PR
        assert system == PR.SENTENCE_SYSTEM and [t["name"] for t in tools] == ["privacy_sentence"]
        self.sent.append(messages[0]["content"])
        if self.private is None:
            raise TimeoutError("down")
        p = self.private(messages[0]["content"]) if callable(self.private) else self.private
        return NS(cost_usd=0.0001, tool_uses=lambda: [{"name": "privacy_sentence", "input": {"private": p}}])


@pytest.fixture()
def lib(smart):
    """The made-up library's view, with no readings before and none left after."""
    from mvp import privacyread as PR
    bot = smart["bot"]
    view = bot.view(bot.store.person(H)["library"])
    shutil.rmtree(PR.folder(view.lib), ignore_errors=True)
    yield NS(bot=bot, view=view, e=smart)
    shutil.rmtree(PR.folder(view.lib), ignore_errors=True)


def _hidden(view):
    from mvp import facts as F
    idx, facts = F.index(view, "UTC")
    hid, topics = F.sensitive_items(view, idx, facts, None)
    return {i for k, i in enumerate(idx.ids) if hid[k]}, {i: topics[k] for k, i in enumerate(idx.ids)}


# ---------------------------------------------------------------- the batch job
def test_the_dry_run_counts_what_the_list_picked_by_route_and_asks_nothing(lib, capsys):
    from mvp import privacyread as PR
    before, _t = _hidden(lib.view)
    c = PR.counts(lib.view)
    assert c["hidden"] == len(before) > 0 and sum(c["by_route"].values()) == c["hidden"]
    assert c["read"] == 0 and c["cleared"] == 0 and c["to_read"] == c["hidden"]
    assert all(k.split(":")[0] in ("theme", "words") for k in c["by_topic"])
    assert PR.main([lib.view.lib, "--dry-run"]) == 0
    out = capsys.readouterr().out
    assert '"estimate_usd"' in out and not os.path.exists(PR.folder(lib.view.lib))
    # counts only: no caption, channel or id of the library is printed
    for i in before:
        it = lib.view.items[i]
        assert i not in out and (it.caption or "~") not in out and (it.creator or "~") not in out


def test_with_no_reading_and_with_only_private_readings_nothing_is_shown_that_was_not(lib):
    from mvp import privacyread as PR
    before, topics = _hidden(lib.view)
    row = PR.run(lib.view, provider=_Reader(), log=lambda s: None, now=NOW)
    assert row["read"] == len(before) and row["cleared"] == 0 and row["failed"] == 0 and row["items_per_s"]
    assert row["prompt"] == PR.PROMPT and "wall_s" in row and "cost_usd" in row
    after, topics2 = _hidden(lib.view)
    assert after == before and topics2 == topics
    assert PR.todo(lib.view) == []                               # read once: a second run asks nothing
    again = _Reader()
    PR.run(lib.view, provider=again, log=lambda s: None, now=NOW)
    assert again.sent == []


def test_an_item_read_as_not_private_is_shown_again_without_a_restart_and_only_while_its_reading_is_fresh(lib):
    from mvp import privacyread as PR
    before, _t = _hidden(lib.view)
    reader = _Reader(private=lambda ch, c: "mistakes" not in c.lower())
    row = PR.run(lib.view, provider=reader, log=lambda s: None, now=NOW)
    clear = {i for i in before if "mistakes" in lib.view.items[i].caption.lower()}
    assert clear and row["cleared"] == len(clear)
    after, topics = _hidden(lib.view)                            # the same index and facts objects: the stamp is seen
    assert after == before - clear and all(topics[i] is None for i in clear)
    # what was sent: parts of at most PART, the person's own items only, a channel and a caption and nothing else
    sent = [r for part in reader.sent for r in part]
    assert max(len(p) for p in reader.sent) <= PR.PART and len(sent) == len(before)
    assert all(set(r) == {"n", "channel", "caption"} for r in sent)
    own = {(PR.channel_of(lib.view.items[i]), PR.caption_of(lib.view.items[i])) for i in before}
    assert {(r["channel"], r["caption"]) for r in sent} == own
    # the stored rows hold no caption and no channel
    text = open(os.path.join(PR.folder(lib.view.lib), "rows.jsonl")).read()
    assert all(lib.view.items[i].caption not in text for i in before) and "Heart Notes" not in text
    # a caption that changed since: its reading no longer counts, the item is hidden and is read again
    one = sorted(clear)[0]
    old = lib.view.items[one].caption
    lib.view.items[one].caption = old + " and my divorce"
    try:
        os.utime(os.path.join(PR.folder(lib.view.lib), "rows.jsonl"), None)
        open(os.path.join(PR.folder(lib.view.lib), "rows.jsonl"), "a").close()
        assert one not in PR.cleared(lib.view) and [i for i, _ch, _c in PR.todo(lib.view)] == [one]
    finally:
        lib.view.items[one].caption = old


def test_the_switch_off_is_as_before_and_a_reading_under_another_prompt_does_not_count(lib, monkeypatch):
    from mvp import privacyread as PR
    before, _t = _hidden(lib.view)
    PR.run(lib.view, provider=_Reader(private=lambda ch, c: False), log=lambda s: None, now=NOW)
    assert _hidden(lib.view)[0] == set()
    monkeypatch.setenv("MVP_PRIVACY_AI", "0")
    assert _hidden(lib.view)[0] == before and not PR.judge_on()
    monkeypatch.delenv("MVP_PRIVACY_AI")
    monkeypatch.setattr(PR, "PROMPT", "privacy_read_v2")
    os.utime(os.path.join(PR.folder(lib.view.lib), "rows.jsonl"), (1, 1))
    assert _hidden(lib.view)[0] == before and len(PR.todo(lib.view)) == len(before)


def test_a_reply_that_is_not_whole_is_asked_once_more_and_a_failed_part_stays_hidden(lib):
    from mvp import privacyread as PR
    before, _t = _hidden(lib.view)
    once = _Reader(private=lambda ch, c: False, short=1)
    row = PR.run(lib.view, provider=once, workers=1, log=lambda s: None, now=NOW)
    assert row["failed"] == 0 and row["read"] == len(before)       # the short reply counted for nothing, then whole
    shutil.rmtree(PR.folder(lib.view.lib))
    twice = _Reader(private=lambda ch, c: False, short=2)
    row = PR.run(lib.view, provider=twice, workers=1, log=lambda s: None, now=NOW)
    assert row["failed"] == min(PR.PART, len(before)) and row["read"] == len(before) - row["failed"]
    assert len(_hidden(lib.view)[0]) == row["failed"]
    shutil.rmtree(PR.folder(lib.view.lib))
    down = _Reader(fail=True)
    row = PR.run(lib.view, provider=down, workers=1, log=lambda s: None, now=NOW)
    assert row["read"] == 0 and _hidden(lib.view)[0] == before
    assert row["stopped"] == ("failing" if len(before) > 2 * PR.PART else None) and row["failed"] <= len(before)


def test_the_run_stops_at_its_cap_and_a_verdict_of_another_shape_counts_for_none(lib):
    from mvp import privacyread as PR
    before, _t = _hidden(lib.view)
    # no request is made that could pass the cap: at 0.6 a part, the second would
    row = PR.run(lib.view, provider=_Reader(cost=0.6), cap=0.6 + PR.estimate(PR.PART) / 2, workers=1,
                 log=lambda s: None, now=NOW)
    assert row["stopped"] == "cap" and row["read"] == min(len(before), PR.PART) and row["cost_usd"] == 0.6
    assert row["first_error"] is None
    bad = NS(send=lambda *a, **k: NS(cost_usd=0.0, tool_uses=lambda: [
        {"name": "privacy_read", "input": {"items": [{"n": 1, "private": "no"}]}}]))
    assert PR.ask(bad, [("a", "b")]) == (None, 0.0)
    out_of_order = NS(send=lambda *a, **k: NS(cost_usd=0.0, tool_uses=lambda: [
        {"name": "privacy_read", "input": {"items": [{"n": 2, "private": False}, {"n": 1, "private": False}]}}]))
    assert PR.ask(out_of_order, [("a", "b"), ("c", "d")])[0] is None
    made_up = NS(send=lambda *a, **k: NS(cost_usd=0.0, tool_uses=lambda: [
        {"name": "privacy_read", "input": {"items": [{"n": 1, "private": True, "topic": "made up"}]}}]))
    assert PR.ask(made_up, [("a", "b")])[0] == [(True, None)]


def test_a_word_far_into_a_caption_is_in_what_the_model_reads():
    from mvp import privacyread as PR
    cap = "A long walk through the old town. " * 12 + "Then my divorce story, part two. " + "More walking. " * 20
    read = PR.caption_of(NS(caption=cap))
    assert len(cap) > PR.CAPTION_CHARS and "divorce" in read and len(read) < len(cap)
    assert PR.caption_of(NS(caption=None)) == ""


def test_the_readings_go_with_the_library_and_a_shown_item_counts_under_no_theme(lib):
    from mvp import facts as F
    from mvp import privacyread as PR
    idx, facts = F.index(lib.view, "UTC")
    before, _t = _hidden(lib.view)
    PR.run(lib.view, provider=_Reader(private=lambda ch, c: False), log=lambda s: None, now=NOW)
    assert os.path.dirname(PR.folder(lib.view.lib)) == lib.view.lib        # inside the library's own folder
    assert all(facts.theme[idx.pos[i]] < 0 for i in before)                # their theme stays unnamed


# ---------------------------------------------------------------- one sentence, in the last check
def _vturn(judge=None, sens=("Ledger Lane",), topics=(), unlock=None):
    from mvp.brain import verify as V
    return V.Turn(message="what did i watch", unlock=unlock, sensitive_names=list(sens), allowed=frozenset(topics),
                  sensitive_judge=judge)


def test_only_a_clear_not_private_lets_a_sentence_with_a_listed_word_pass_and_it_is_asked_once():
    from mvp.brain import verify as V
    food = "Most of it is healthy weeknight dinners and one church architecture tour."
    asked = []

    def says(v):
        def fn(text):
            asked.append(text)
            if v == "raise":
                raise TimeoutError("down")
            return v
        return fn
    assert V._sensitive(food, _vturn())                                   # no small model: the list decides
    t = _vturn(says(False))
    assert not V._sensitive(food, t) and not V._sensitive(food, t) and len(asked) == 1
    assert V._opened(t, food) == V._ALL_TOPICS and V._opened(t, "another sentence") is None
    for v in (True, None, "raise", "no", 0):
        assert V._sensitive(food, _vturn(says(v))), v                     # private, no answer, not a yes or no
    # a sentence with no listed word is never sent
    n = len(asked)
    assert not V._sensitive("Most of it is pasta and bread.", _vturn(says(True))) and len(asked) == n
    # a name marked private in their library stops the sentence whatever the model would say
    assert V._sensitive("Ledger Lane posts every week.", _vturn(says(False))) and len(asked) == n
    # insight's own word check reads the sentence with every topic's words taken out
    from mvp import profile as P
    assert not P.sensitive(V._mask_unlocked(food, V._opened(t, food)))


def test_the_wiring_gives_no_judge_without_a_small_model_consent_or_the_switch(smart, monkeypatch):
    from mvp import brainwire as BW
    bot = smart["bot"]
    turn = NS()
    bot.brain_provider = object()
    assert BW.privacy_judge(bot, H, "hi", turn) is None                   # a fake chat model and no fake judge
    bot.brain_privacy = j = _Judge(False)
    fn = BW.privacy_judge(bot, H, "what did i watch", turn)
    assert fn("It is about healthy dinners.") is False and turn.privacy_judged["not_private"] == 1
    assert "<message>\nwhat did i watch" in j.sent[0] and "healthy dinners" in j.sent[0]
    bot.brain_privacy = _Judge(None)
    fn = BW.privacy_judge(bot, H, "hi", turn)
    assert fn("It is about healthy dinners.") is None and turn.privacy_judged["no_answer"] == 1
    monkeypatch.setenv("MVP_PRIVACY_JUDGE", "0")
    assert BW.privacy_judge(bot, H, "hi", turn) is None
    monkeypatch.delenv("MVP_PRIVACY_JUDGE")
    bot.store.x("UPDATE people SET consent_version=? WHERE handle=?", ("v1", H))
    assert BW.privacy_judge(bot, H, "hi", turn) is None
    monkeypatch.setattr(BW.llm, "spent_claude", lambda: 10 ** 6)
    bot.store.x("UPDATE people SET consent_version=? WHERE handle=?", ("v1+anthropic", H))
    bot.brain_privacy = j = _Judge(False)
    assert BW.privacy_judge(bot, H, "hi", turn)("It is about healthy dinners.") is None and j.sent == []   # the cap


def test_through_the_whole_check_a_sentence_the_model_clears_is_sent_and_one_it_does_not_is_dropped(smart):
    from mvp import brainwire as BW
    bot = smart["bot"]
    extra = "None of it is about investing."
    seen = {}
    real = BW.BL.run_turn

    def spy(prov, turn, text, screen, **kw):
        seen["rec"] = real(prov, turn, text, screen, **kw)
        seen["screen"] = str(screen)
        return seen["rec"]

    def reasons():
        smart["clock"][0] += timedelta(minutes=2)
        _o, _c, d = send(smart, OCT_Q, [[tu("breakdown", OCT)]] + [[ga(TRUE_LEAD, [TRUE_POINT, extra])]] * 3)
        out = [o for v in seen["rec"]["verdicts"] for o in v["outcomes"] if o["text"] == extra]
        return set(out[0]["reasons"]), d
    BW.BL.run_turn = spy
    try:
        got, d = reasons()
        assert "sensitive" in got and "privacy_judge" not in d["rec"]     # no small model: as before
        bot.brain_privacy = j = _Judge(True)
        got, d = reasons()
        assert "sensitive" in got and d["rec"]["privacy_judge"]["private"] >= 1
        bot.brain_privacy = j = _Judge(False)
        got, d = reasons()
        assert "sensitive" not in got, got
        pj = d["rec"]["privacy_judge"]
        assert pj["not_private"] >= 1 and pj["asked"] == len(j.sent) and pj["prompt"] == "privacy_sentence_v1"
        assert "privacy" not in seen["screen"]                            # nothing of it on the model's screen
    finally:
        BW.BL.run_turn = real


def test_their_privacy_page_says_in_counts_what_the_reading_changed(lib):
    from mvp import privacyread as PR
    from mvp.channels.web import WebChannel
    ch = WebChannel(serve=False)
    ch.attach(lib.bot)
    ch.ready = True
    r = ch.privacy_page(H)["reading"]
    assert r["on"] and r["judge"] and r["hidden"] == r["by_theme"] + r["by_words"] and r["read"] == 0
    names = ch.privacy_page(H)["names"]
    assert names                                                          # the made-up library marks one channel
    PR.run(lib.view, provider=_Reader(private=lambda c, t: False), log=lambda s: None, now=NOW)
    p = ch.privacy_page(H)
    assert p["reading"]["cleared"] == p["reading"]["read"] == r["hidden"] and p["reading"]["to_read"] == 0
    assert p["names"] == []                                               # no item of it is hidden: no longer marked
    page = open(os.path.join(os.path.dirname(HERE), "channels", "chat_page.html")).read()
    assert 'id="priv-reading"' in page


# ---------------------------------------------------------------- after review: the shown state, end to end
def test_a_channel_whose_items_were_read_as_not_private_is_counted_named_and_passes_the_whole_check(lib):
    """The founder's complaint, the other way round from mvp59's test: before the reading the channel cannot be
    named and the answer is lost; after it, the tools count its items, the name index holds it and the same
    sentence is sent."""
    from mvp import brainwire as BW
    from mvp import privacyread as PR
    from mvp.brain import verify as V
    from mvp.tests.test_brain_r36_wire import Y24
    from mvp.tests.test_brain_tools import call
    args = {"by": "theme", "window": Y24}
    lead = "In 2024, Heart Notes[r1.channels[0]] led with 50[r1.channels[0].items] videos."
    seen = {}
    real = BW.BL.run_turn

    def spy(prov, turn, text, screen, **kw):
        seen["v"] = V.Turn.of(turn)
        seen["rec"] = real(prov, turn, text, screen, **kw)
        return seen["rec"]

    def ask():
        lib.e["clock"][0] += timedelta(minutes=2)
        out, _c, _d = send(lib.e, "top channels i watched in 2024?",
                           [[tu("breakdown", {"by": "channel", "window": Y24})], [ga(lead)]] + [[ga(lead)]] * 2)
        return out
    BW.BL.run_turn = spy
    try:
        before = call(lib.e, "breakdown", args, message="themes in 2024")[0]
        assert "Heart Notes" not in ask() and seen["v"].sensitive_names == ["Heart Notes"]
        PR.run(lib.view, provider=_Reader(private=lambda ch, c: False), log=lambda s: None, now=NOW)
        assert ask() == "In 2024, Heart Notes led with 50 videos."
        assert seen["v"].sensitive_names == [] and "Heart Notes" in seen["v"].names
        outs = [o for v in seen["rec"]["verdicts"] for o in v["outcomes"]]
        assert outs and all(o["kept"] and not o["reasons"] for o in outs)
        after = call(lib.e, "breakdown", args, message="themes in 2024")[0]
    finally:
        BW.BL.run_turn = real
    # the counts stay whole: the 50 are in the total and under no theme; no theme row is new or renamed
    b, a = json.loads(json.dumps(before, default=str)), json.loads(json.dumps(after, default=str))

    names = lambda d: [t.get("name") for t in d["sheet"]["themes"]]   # noqa: E731
    assert names(a) == names(b) and all(n for n in names(a))
    ta, tb = a["sheet"]["totals"], b["sheet"]["totals"]
    themed = lambda d: sum(t["items"] for t in d["sheet"]["themes"])   # noqa: E731
    assert ta["items"] - tb["items"] == 50 and themed(a) == themed(b)       # the 50 are under no theme
    assert b["meta"]["hidden"]["sensitive"] == 50 and a["meta"]["hidden"]["sensitive"] == 0
    assert abs(sum(t["share"] for t in a["sheet"]["themes"]) - themed(a) / ta["items"]) < 0.001


def test_the_live_providers_build_and_their_requests_hold_the_rule_the_form_and_room_to_answer(monkeypatch):
    """No request is made: the providers are built as the job and the turn build them, and the body they would
    send is read."""
    from mvp import brainwire as BW
    from mvp import privacyread as PR
    for prov, system, tool, prompt in ((PR.new_provider(), PR.SYSTEM, PR.TOOL, PR.PROMPT),
                                       (BW.small_provider(PR.SENTENCE_PROMPT, "x"), PR.SENTENCE_SYSTEM,
                                        PR.SENTENCE_TOOL, PR.SENTENCE_PROMPT)):
        body = prov.body(system, [tool], [{"role": "user", "content": "x"}], 400)
        assert body["model"] == PR.model() == "claude-haiku-5-5" and prov.prompt_version == prompt
        assert body["tools"][0]["name"] == tool["name"] and PR.RULE in body["system"][0]["text"]
        assert json.dumps(body)                                           # it can be sent as JSON
    monkeypatch.setattr(BW, "_PROV", {})
    bot = NS(brain_privacy=None, brain_provider=None)
    assert BW.privacy_provider(bot).prompt_version == PR.SENTENCE_PROMPT
    assert BW.privacy_provider(NS(brain_privacy=None, brain_provider=object())) is None


def test_a_turn_reads_a_sentence_once_and_no_more_than_its_ceiling_and_a_failure_says_its_kind(smart):
    from mvp import brainwire as BW
    from mvp import privacyread as PR
    bot = smart["bot"]
    bot.brain_privacy = j = _Judge(False)
    turn = NS()
    fn = BW.privacy_judge(bot, H, "hi", turn)
    assert fn("One about investing.") is False and fn("One about investing.") is False and len(j.sent) == 1
    for n in range(BW.PRIVACY_ASKS + 3):
        fn(f"Another about investing, number {n}.")
    assert len(j.sent) == BW.PRIVACY_ASKS == turn.privacy_judged["asked"]
    assert fn("One more about investing.") is None                         # past the ceiling: it stays stopped
    line = [x for x in BW.timing_lines({"privacy_judge": dict(turn.privacy_judged, seconds=0.4)}, debug=True)
            if "Private-topic reading" in x]
    assert line and "investing" not in line[0]
    why = []
    assert PR.sentence(_Judge(None), "x", "y", why=why) is None and why == ["TimeoutError"]
    assert PR.ask(_Reader(fail=True), [("a", "b")], why=why) == (None, 0.0) and why[-1] == "TimeoutError"
    assert PR.ask(_Reader(short=1), [("a", "b"), ("c", "d")], why=why)[0] is None and why[-1] == "not the form"


def test_the_readings_come_over_to_a_new_library_folder_and_the_dry_run_counts_channels(lib, tmp_path):
    from mvp import privacyread as PR
    c = PR.counts(lib.view)
    assert c["channels_marked"] == 1 and c["nothing_to_read"] == 0
    PR.run(lib.view, provider=_Reader(private=lambda ch, c: False), log=lambda s: None, now=NOW)
    assert PR.counts(lib.view)["channels_marked"] == 0
    new = tmp_path / "newlib"
    assert PR.carry(lib.view.lib, str(new)) and not PR.carry(lib.view.lib, str(new))     # once; never over a file
    assert open(os.path.join(PR.folder(str(new)), "rows.jsonl")).read() == \
        open(os.path.join(PR.folder(lib.view.lib), "rows.jsonl")).read()
    assert not PR.carry(None, str(tmp_path / "other")) and not PR.carry(str(tmp_path / "none"), str(tmp_path / "o"))
