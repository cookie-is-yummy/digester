"""mvp44: a series read by code from titles, a search that leaves out a channel, when each part of the answer's last
stretch happened, the step line of a rewrite round, the older bot's outside picks chosen as the chat core chooses
them, and the page told which older path took a message. Made-up library and words only."""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402
from mvp.tests.test_brain_r36_wire import OCT, OCT_Q, TRUE_LEAD, ga, send, tu, wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401


def test_a_title_names_its_series_and_its_part_only_with_a_marker_and_a_name():
    from mvp.brain import tools as TL
    assert TL.series_names("Watercolor portrait lesson 2") == (2, ("watercolor portrait",))
    assert TL.series_names("Chapter 3 | Paper folding basics") == (3, ("paper folding basics",))
    assert TL.series_names("Paper folding basics - Part 12: the crane")[0] == 12
    assert "paper folding basics" in TL.series_names("Paper folding basics - Part 12: the crane")[1]
    assert TL.series_names("Top 10 watercolor mistakes") == (None, ())       # a number, no marker
    assert TL.series_names("Part 2") == (None, ()) or TL.series_names("Part 2")[1] == ()   # a marker, no name


def test_search_rows_of_one_series_say_their_part_and_the_parts_in_the_history(smart):
    from mvp.tests.test_brain_r38_search import backend
    from mvp.brain import tools as TL
    from mvp.tests.test_brain_tools import turn
    backend(smart)
    t = turn(smart, "watercolor lessons", search=smart["bot"] and __import__("mvp.brain.searchback", fromlist=["x"])
             .engine_search(smart["bot"]))
    r = TL.call(t, "search", {"query": "watercolor portrait lesson", "limit": 6})
    rows = [x for x in r["sheet"]["items"] if "series" in x]
    assert rows, r
    for x in rows:
        assert x["series"] == TL.SERIES_CELL and not any(c.isdigit() for c in x["series"])   # nothing to count
    assert any("`series`" in n for n in r["meta"]["notes"])
    # a channel left out never comes back, and the result says which was left out
    chan = rows[0]["channel"]
    r2 = TL.call(t, "search", {"query": "watercolor portrait lesson", "limit": 6, "not_channels": [chan.upper()]})
    assert not r2.get("is_error") and all(x["channel"] != chan for x in r2["sheet"]["items"]), r2
    assert r2["sheet"]["not_channels"] == [chan.upper()] and r2["sheet"]["not_channels_no_row"] == []
    r3 = TL.call(t, "search", {"query": "watercolor portrait lesson", "limit": 6, "not_channels": ["No Such Studio"]})
    assert r3["sheet"]["not_channels_no_row"] == ["No Such Studio"]            # the model sees the name matched nothing
    t4 = turn(smart, "what did i save in october")
    r4 = TL.call(t4, "items", {"window": {"words": "in october"}, "limit": 10})
    assert any(x.get("series") == TL.SERIES_CELL for x in r4["sheet"]["items"]), r4   # a list of items says it too


def test_a_sentence_on_the_series_and_one_on_what_sets_a_channel_apart_pass_the_check(smart):
    from mvp.tests.test_brain_r38_search import ASK, SAVES_Q, backend
    from mvp.brain import provider as P
    backend(smart)
    r1 = [tu("search", {"query": "watercolor portrait lesson", "limit": 6})]
    lead = ("Watercolor portrait lesson 1[r1.items[0]] is part of a series by Wet Paper[r1.items[0].channel], so "
            "the best next step is to watch the series in order.")
    point = ("What sets Wet Paper[r1.items[0].channel] apart is slow, step by step teaching rather than quick tips.")
    form = P.tool_use("give_answer", {"lead": lead, "points": [point], "items": [{"ref": "r1.items[0]"}]})
    metas = []
    smart["ch"].send_meta = lambda h, meta: metas.append(meta)
    out, _c, d = send(smart, SAVES_Q, [r1, [form]], ASK)
    assert d["decision"] == "sent", d
    assert "series in order" in out and "step by step" in out, out
    lines = " | ".join(metas[-1]["steps"])
    assert "Checked at" in lines and "rewrite asked" not in lines, lines   # no rewrite round was spent on them


def test_the_turn_marks_when_the_answer_came_back_was_checked_and_was_rewritten(smart):
    from mvp import brainwire as BW
    steps, metas = [], []
    smart["ch"].step = lambda h, words: steps.append(words)
    smart["ch"].send_meta = lambda h, meta: metas.append(meta)
    false_lead = "You saved 99[r1.totals.items] items in October."
    out, _c, d = send(smart, OCT_Q, [[tu("breakdown", OCT)], [ga(false_lead)], [ga(TRUE_LEAD)]])
    assert d["decision"] == "sent", d
    assert BW.STEP_WORDS["repair"] in steps                       # the wait is named while the rewrite runs
    lines = " | ".join(metas[-1]["steps"])
    for words in ("Whole answer back at", "Checked at", "rewrite asked at", "Rewrite back at", "Rewrite checked at"):
        assert words in lines, lines
    assert "99" not in lines and "October" not in lines         # labels and seconds only


def test_the_kind_of_the_next_request_is_read_from_the_messages_alone():
    from mvp import brainwire as BW
    use = lambda i, n: {"type": "tool_use", "id": i, "name": n, "input": {}}   # noqa: E731
    err = lambda i: {"type": "tool_result", "tool_use_id": i, "content": "x", "is_error": True}   # noqa: E731
    ok = lambda i: {"type": "tool_result", "tool_use_id": i, "content": "x"}   # noqa: E731
    u0 = {"role": "user", "content": "hello"}
    assert BW.round_kind([u0]) == "thinking"
    a = {"role": "assistant", "content": [use("a", "give_answer")]}
    assert BW.round_kind([u0, a, {"role": "user", "content": [err("a")]}]) == "repair"
    b = {"role": "assistant", "content": [use("a", "give_answer"), use("b", "search")]}
    assert BW.round_kind([u0, b, {"role": "user", "content": [ok("b"), err("a")]}]) == "regroup"
    c = {"role": "assistant", "content": [use("b", "search")]}
    assert BW.round_kind([u0, c, {"role": "user", "content": [err("b")]}]) == "thinking"


def vid(i, title, channel, secs, views, likes=None, about=""):
    return {"id": i, "snippet": {"title": title, "channelTitle": channel, "description": about,
                                 "liveBroadcastContent": "none", "categoryId": "26", "publishedAt": "2025-03-01T00:00:00Z"},
            "status": {"privacyStatus": "public", "embeddable": True, "madeForKids": False},
            "contentDetails": {"duration": f"PT{secs}S"},
            "statistics": {"viewCount": str(views), **({"likeCount": str(likes)} if likes is not None else {})}}


def test_the_older_bots_outside_picks_are_chosen_as_the_chat_core_chooses_them_in_the_one_switch_version(
        smart, monkeypatch):
    from mvp import outside as O, config
    from mvp.schema import RuleSpec
    monkeypatch.setenv(config.YOUTUBE_KEY_ENV, "made-up-key")
    vids = [vid("vidSHORT001", "watercolor sky #shorts", "Clips", 30, 900000, 50000),
            vid("vidLOUD0001", "WATERCOLOR SKY IN ONE MINUTE WOW", "Loud", 400, 900000, 50000),
            vid("vidTINY0001", "Watercolor sky tutorial", "Tiny", 500, 12, 1),
            vid("vidGOOD0001", "Watercolor sky tutorial for beginners", "Wet Studio", 900, 400000, 30000),
            vid("vidGOOD0002", "Painting a watercolor sky, step by step", "Wet Studio", 800, 300000, 20000),
            vid("vidGOOD0003", "Watercolor sky washes explained", "Slow Brush", 700, 80000, 5000)]
    asked = []

    def http(url, params, key):
        asked.append(dict(params))
        if "search" in url:
            return {"items": [{"id": {"videoId": v["id"]}} for v in vids]}
        return {"items": vids}
    spec = RuleSpec.model_validate({"when": {"type": "now"}, "do": [{"action": "message.send"}],
                                    "content": {"source": "library", "goal": "watercolor sky tutorial",
                                                "searches": ["watercolor sky tutorial"]}})
    out = O.Outside(smart["bot"].store, http=http).find(H, spec, ["watercolor sky tutorial"])
    assert out["status"] == "shown", out
    ids = [v["video_id"] for v in out["picks"]]
    assert set(ids) <= {"vidGOOD0001", "vidGOOD0002", "vidGOOD0003"} and "vidGOOD0003" in ids, ids
    assert len({v["channel"] for v in out["picks"]}) == len(out["picks"])           # one per channel
    assert all(set(v) <= {"video_id", "title", "channel", "duration_s", "category"} for v in out["picks"])   # A-009
    assert asked[0]["maxResults"] == 50 and "statistics" in asked[1]["part"]


def test_the_page_is_told_which_older_path_took_a_message_the_chat_core_was_not_asked_about(smart):
    from mvp.runtime import Runtime
    notes = {}
    ch = smart["ch"]
    ch.core = {}
    ch.core_note = lambda h, note: notes.__setitem__(h, note)
    rt = Runtime.__new__(Runtime)
    rt.channel = ch
    rt._older_note(H, {"intent": "new_rule"})
    assert notes[H]["answered"] is False and "new_rule" in notes[H]["words"] and notes[H]["reason"] == "older:new_rule"
    notes.clear()
    rt._older_note(H, {"intent": "brain"})                      # the chat core's own answer: nothing to add
    rt._older_note(H, {})                                       # no label: nothing to say
    ch.core = {H: {"answered": True}}
    rt._older_note(H, {"intent": "ask"})                        # the chat core already said who answered
    assert notes == {}


def test_the_series_cell_gives_no_number_to_count_with_and_a_series_sentence_costs_no_rewrite(smart):
    from mvp.tests.test_brain_r38_search import ASK, SAVES_Q, backend
    from mvp.brain import provider as P
    backend(smart)
    r1 = [tu("search", {"query": "watercolor portrait lesson", "limit": 6})]

    def ask(lead):
        metas = []
        smart["ch"].send_meta = lambda h, meta: metas.append(meta)
        form = P.tool_use("give_answer", {"lead": lead, "points": [], "items": [{"ref": "r1.items[0]"}]})
        out, _c, _d = send(smart, SAVES_Q, [r1, [form], [form]], ASK)
        return out, " | ".join(metas[-1]["steps"]) if metas else ""
    out, lines = ask("Watercolor portrait lesson 1[r1.items[0]] is part of a series[r1.items[0].series] by "
                     "Wet Paper[r1.items[0].channel], so watch it in order.")
    assert "part of a series" in out and "rewrite asked" not in lines, (out, lines)
    out, lines = ask("You saved 99[r1.items[0].series] watercolor lessons.")
    assert "You saved 99" not in out, out                          # the cell holds no number: the count is refused
