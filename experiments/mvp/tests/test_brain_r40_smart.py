"""mvp40 (docs/amendments.md A-023, Proposed; DESIGN 37): the personal context document as a result the model cites
(r0), the assistant's own lines, the outside search tool, and the larger model as a switch. Made-up library and
messages, the fake provider and a fake YouTube: no model call, no network, no money."""
import os
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import NOW, brain, built, call, no_real_keys  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402
from mvp.tests.test_brain_r36_wire import OCT, OCT_Q, TRUE_LEAD, ga, send, tu, wired  # noqa: E402,F401
from mvp.tests.test_brain_r38_search import ASK, SAVES_Q  # noqa: E402

MINE = "I am learning to cook and want quick dinners.\nI prefer short videos."
VIDS = [{"video_id": "vidAAAAAAA1", "title": "Easy lemon pasta for beginners", "channel": "Fresh Finds Kitchen",
         "duration_s": 480},
        {"video_id": "vidAAAAAAA2", "title": "Ten minute garlic noodles", "channel": "Quick Plates", "duration_s": 300}]


@pytest.fixture()
def smart(wired, monkeypatch):
    from mvp.selftest import WordPool
    monkeypatch.setenv("MVP_BRAIN_NEXT", "1")
    monkeypatch.setenv("MVP_BRAIN_CONTEXT", "1")
    monkeypatch.setenv("MVP_BRAIN_PROMPT", "brain_v9")   # written for the prompt before brain_v10
    monkeypatch.setenv("MVP_BRAIN_WEB", "1")
    wired["bot"].pool = WordPool()
    return wired


def doc(e):
    from mvp.brain import notes as NT
    return NT.load(e["bot"].store, H)


def fake_youtube(monkeypatch, calls):
    from mvp.brain import outsideweb as OW
    monkeypatch.setattr(OW, "youtube", lambda store, h, q, limit, http=None, now=None, opts=None: (
        calls.append(q), {"status": "ok", "rows": [dict(title=v["title"], channel=v["channel"],
                                                        video_id=v["video_id"], minutes=v["duration_s"] / 60)
                                                   for v in VIDS[:limit]]})[1])


# ---------------------------------------------------------------- switches and the model
def test_nothing_new_is_on_by_default_or_with_the_second_slice(wired, monkeypatch):
    from mvp import brainwire as BW
    from mvp.brain import switches as SW
    monkeypatch.setenv("MVP_BRAIN_NEXT", "1")
    assert not SW.on("context") and not SW.on("web")
    names = [t["name"] for t in BW.tool_list()]
    assert "update_context" not in names and "outside_search" not in names and "learned" in names
    assert BW.prompt_version() == "brain_v5" and BW.MODEL == "claude-haiku-5-5"


def test_the_tools_follow_their_switches_and_the_persons_own_yes(smart):
    from mvp import brainwire as BW
    names = [t["name"] for t in BW.tool_list()]
    assert "update_context" in names and "outside_search" not in names and "learned" not in names
    names = [t["name"] for t in BW.tool_list(web=True)]
    assert "outside_search" in names and names[-1] == "give_answer" and names[:-1] == sorted(names[:-1])
    assert BW.prompt_version() == "brain_v9" and "outside_search" in BW.system_text()


def test_only_the_two_known_models_can_be_named():
    from mvp import brainwire as BW
    import json
    table = json.load(open(os.path.join(os.path.dirname(os.path.dirname(HERE)), 'lib', 'ai_prices.json')))['models']
    assert BW.model_of({}) == "claude-haiku-5-5" and BW.limits_of("claude-haiku-5-5") == (3, 7.0, 11.0, 15.0)
    assert BW.model_of({"MVP_BRAIN_MODEL": "claude-sonnet-5-5"}) == "claude-sonnet-5-5"
    assert BW.model_of({"MVP_BRAIN_MODEL": "some-other-model"}) == "claude-haiku-5-5"
    assert BW.limits_of("claude-sonnet-5-5")[0] == 8 and "claude-sonnet-5-5" in table


# ---------------------------------------------------------------- the document as a result (r0)
def test_their_own_text_is_a_result_the_answer_cites_and_the_footer_marks_it(smart):
    from mvp.brain import notes as NT
    NT.set_text(smart["bot"].store, H, MINE, None, NOW)
    ch, got = smart["ch"], []
    ch.send_meta = lambda h, meta: got.append(meta)
    lead = TRUE_LEAD
    point = 'You wrote that you "prefer short videos"[r0.about[1].text], so start with the shortest ones.'
    _o, _c, d = send(smart, OCT_Q, [[tu("breakdown", OCT)], [ga(lead, [point])]])
    assert d["decision"] == "sent", d["reason"]
    blocks = got[0]["blocks"]
    assert blocks[1]["personal"] is True and blocks[0]["personal"] is False
    assert [s["kind"] for s in got[0]["sources"]].count("context") == 1


def test_a_quote_that_is_not_in_the_document_is_still_refused(smart):
    from mvp.brain import notes as NT
    NT.set_text(smart["bot"].store, H, MINE, None, NOW)
    point = 'You said you are "an expert chef"[r0.about[0].text].'
    _o, _c, d = send(smart, OCT_Q, [[tu("breakdown", OCT)], [ga(TRUE_LEAD, [point])], [ga(TRUE_LEAD, [point])]])
    assert "expert chef" not in _o


# ---------------------------------------------------------------- the assistant's own lines
def test_the_assistant_adds_a_line_and_it_is_stored_and_shown_as_a_change(smart):
    ch, got = smart["ch"], []
    ch.send_meta = lambda h, meta: got.append(meta)
    add = tu("update_context", {"action": "add", "text": "Mostly watches cooking channels and wants quick dinners",
                                "section": "about"})
    _o, _c, d = send(smart, OCT_Q, [[add, tu("breakdown", OCT)], [ga(TRUE_LEAD)]])
    assert d["decision"] == "sent", d["reason"]
    assert [(x["text"], x["by"], x["sec"]) for x in doc(smart)["lines"]] == [
        ("Mostly watches cooking channels and wants quick dinners", "assistant", "about")]
    assert got[0]["context_changes"] == [{"action": "added", "text": doc(smart)["lines"][0]["text"],
                                          "section": "About me"}]
    assert "update_context" not in " ".join(got[0]["steps"]) and "Working" not in got[0]["steps"]
    # the next turn reads it as the assistant's line, and can remove it by its text
    rm = tu("update_context", {"action": "remove", "old": "wants quick dinners"})
    send(smart, OCT_Q, [[rm, tu("breakdown", OCT)], [ga(TRUE_LEAD)]])
    assert doc(smart)["lines"] == []


@pytest.mark.parametrize("text,why", [
    ("Watched 61 videos of one channel in October", "digits"),
    ("Follows @noodle.nights closely for dinners", "handle"),
    ("See https://example.com for their list", "link"),
    ("Watches a lot of dating advice lately", "private"),
    ("", "lines"),
])
def test_a_line_with_a_figure_a_quote_a_handle_or_a_private_topic_is_refused(brain, text, why):
    r, t = call(brain, "update_context", {"action": "add", "text": text, "section": "about"})
    assert r.get("is_error") and why in r["error"] and not getattr(t, "context_edits", None)


def test_never_mention_clears_the_assistants_lines_too_and_their_text_stays_off_the_screen(brain):
    from mvp.brain import notes as NT
    st = brain["bot"].store
    NT.set_text(st, H, "I love sourdough baking.\nI prefer short videos.", None, NOW)
    assert NT.ai_apply(st, H, [{"action": "add", "text": "Bakes bread most weekends at home", "section": "about"}], NOW)
    NT.ai_apply(st, H, [{"action": "replace", "old": "Bakes bread most weekends", "section": "about",
                         "text": "Bakes sourdough most weekends at home"}], NOW)
    NT.never(st, H, "sourdough")
    d = NT.load(st, H)
    assert [x["by"] for x in d["lines"]] == ["you", "you"]      # the assistant's line is gone; theirs stay stored
    sheet = NT.context_sheet(brain["bot"], {"handle": H, "library": brain["person"]["library"]} if "person" in brain
                             else {"handle": H})
    assert "sourdough" not in str(sheet)


# ---------------------------------------------------------------- the outside search
def test_no_outside_tool_until_the_person_allows_it_and_code_answers_the_command(smart, monkeypatch):
    from mvp.brain import outsideweb as OW
    assert OW.engine(smart["bot"], {"handle": H}) is None
    out, calls, d = send(smart, "allow web search")
    assert "YouTube" in out and "stop web search" in out and not calls
    assert OW.engine(smart["bot"], {"handle": H}) is not None
    out, _c, _d = send(smart, "stop web search")
    assert OW.engine(smart["bot"], {"handle": H}) is None


def test_an_outside_row_is_a_web_source_and_never_one_of_their_items(smart, monkeypatch):
    calls = []
    fake_youtube(monkeypatch, calls)
    send(smart, "allow web search")
    ch, got = smart["ch"], []
    ch.send_meta = lambda h, meta: got.append(meta)
    r1 = [tu("search", {"query": "watercolor ideas", "limit": 6}),
          tu("outside_search", {"query": "easy lemon pasta @someone 2024", "site": "youtube", "limit": 2})]
    lead = "A new find from YouTube is Easy lemon pasta for beginners[r2.items[0].title]."
    _o, _c, d = send(smart, SAVES_Q, [r1, [ga(lead)]], ASK)
    assert d["decision"] == "sent", d["reason"]
    assert calls == ["easy lemon pasta"]                      # the handle and the digits never left
    web = [s for s in got[0]["sources"] if s["kind"] == "web"]
    assert len(web) == 1 and web[0]["url"] == "https://www.youtube.com/watch?v=vidAAAAAAA1"
    assert got[0]["counts"]["web"] == 1 and got[0]["counts"]["items"] == 0
    assert "Searching the web for new ideas" in got[0]["steps"]


@pytest.mark.parametrize("query,why", [
    ("dating advice for men", "personal topic"),
    ("one two three four five six seven eight nine", "plain words"),
])
def test_a_private_or_long_query_never_leaves(brain, query, why):
    from mvp.tests.test_brain_tools import turn
    from mvp.brain import tools as TL
    t = turn(brain, "anything new to try")
    sent = []
    t.outside = lambda site, q, limit, opts=None: sent.append(q) or {"status": "ok", "rows": []}
    r = TL.call(t, "outside_search", {"query": query, "site": "youtube", "limit": 2})
    assert r.get("is_error") and why in r["error"] and not sent


def test_instagram_is_refused_in_plain_words_until_a_token_is_set(brain, monkeypatch):
    from mvp.brain import outsideweb as OW
    monkeypatch.delenv(OW.IG_TOKEN_ENV, raising=False)
    got = OW.instagram(brain["bot"].store, "lemon pasta", 3)
    assert got["status"] == "off" and "not connected" in got["line"]


def test_instagram_hashtag_search_reads_only_permalinks_through_the_graph_api(brain, monkeypatch):
    from mvp.brain import outsideweb as OW
    monkeypatch.setattr(OW.O, "_secret", lambda name: "made-up-token" if name == OW.IG_TOKEN_ENV else None)
    monkeypatch.setenv(OW.IG_USER_ENV, "17800000000000000")
    seen = []

    def http(url, params, token):
        seen.append((url, dict(params)))
        if url.endswith("/ig_hashtag_search"):
            return {"data": [{"id": "17843000000000000"}]}
        return {"data": [{"id": "1", "caption": "Lemon pasta in ten minutes", "permalink": "https://www.instagram.com/p/AbC123/"},
                         {"id": "2", "caption": "x", "permalink": "https://evil.example/p/1/"}]}
    got = OW.instagram(brain["bot"].store, "lemon pasta", 3, http=http)
    assert got["status"] == "ok" and [r["permalink"] for r in got["rows"]] == ["https://www.instagram.com/p/AbC123/"]
    assert seen[0][1]["q"] == "lemonpasta" and all("token" not in str(p) for _u, p in seen)


# ---------------------------------------------------------------- the page's document view
def test_the_page_reads_and_edits_the_document_through_the_channel(smart):
    from mvp.brain import notes as NT
    from mvp.channels.web import WebChannel
    ch = WebChannel(serve=False)
    ch.bot = smart["bot"]
    assert ch.context_doc("+10000000000") is None and not ch.context_post({"handle": "+10000000000", "text": "x"})
    ver = ch.context_doc(H)["ver"]
    assert ch.context_post({"handle": H, "text": MINE, "ver": ver}) == {"ok": True}
    assert ch.context_post({"handle": H, "text": "late", "ver": ver}) == {"ok": False}     # it changed since
    NT.ai_apply(smart["bot"].store, H, [{"action": "add", "text": "Likes quick dinners on weeknights",
                                         "section": "about"}], smart["bot"].clock())
    got = ch.context_doc(H)
    about = got["sections"][0]
    assert got["on"] is True and got["can_undo"] and about["title"] == "About me"
    assert [(x["text"], x["by"]) for x in about["lines"]][-1] == ("Likes quick dinners on weeknights", "assistant")
    assert got["text"].startswith("## About me\n- I am learning to cook") and "## Recent memory" in got["text"]
    assert ch.context_post({"handle": H, "undo": True}) == {"ok": True}
    assert len(ch.context_doc(H)["sections"][0]["lines"]) == 2
    with open(os.path.join(os.path.dirname(HERE), "channels", "chat_page.html"), encoding="utf-8") as f:
        page = f.read()
    assert "/api/context" in page and "<script src" not in page and "embed/" in page


# ---------------------------------------------------------------- review fixes
def test_a_declined_turn_stores_no_line_of_the_assistants(smart):
    add = tu("update_context", {"action": "add", "text": "Mostly watches cooking channels and wants quick dinners",
                                "section": "about"})
    # a call to `learned` (no backend here) declines the turn: today's bot answers, and nothing is stored
    _o, _c, d = send(smart, OCT_Q, [[add, tu("learned", {"topic": "cooking"})], [ga(TRUE_LEAD)]])
    assert d["decision"] != "sent", d
    assert doc(smart)["lines"] == []


def test_the_assistants_note_and_an_outside_title_never_pass_as_their_words(smart, monkeypatch):
    from mvp.brain import notes as NT
    note = "Mostly watches cooking channels and wants quick dinners"
    assert NT.ai_apply(smart["bot"].store, H, [{"action": "add", "text": note, "section": "about"}], NOW)
    point = f'You said you "{note.lower()}"[r0.about[0].text].'
    out, _c, d = send(smart, OCT_Q, [[tu("breakdown", OCT)], [ga(TRUE_LEAD, [point])], [ga(TRUE_LEAD, [point])]])
    assert "You said" not in out
    fake_youtube(monkeypatch, [])
    send(smart, "allow web search")
    r1 = [tu("search", {"query": "watercolor ideas", "limit": 6}),
          tu("outside_search", {"query": "easy lemon pasta", "site": "youtube", "limit": 1})]
    lead = 'You said "Easy lemon pasta for beginners"[r2.items[0].title] is what you want.'
    out, _c, d = send(smart, SAVES_Q, [r1, [ga(lead)], [ga(lead)]], ASK)
    assert "You said" not in out


def test_a_channels_name_or_a_whole_title_of_their_history_never_leaves(brain):
    from mvp.brain import tools as TL
    from mvp.tests.test_brain_tools import turn
    t = turn(brain, "anything new to try")
    sent = []
    t.outside = lambda site, q, limit, opts=None: sent.append(q) or {"status": "ok", "rows": []}
    r = TL.call(t, "breakdown", OCT)
    name = r["sheet"]["channels"][0]["name"]
    bad = TL.call(t, "outside_search", {"query": f"{name} best videos", "site": "youtube", "limit": 2})
    assert bad.get("is_error") and "channel" in bad["error"] and not sent
    t.results["r9"] = {"rid": "r9", "tool": "items", "sheet": {"items": [{"title": "Slow braised lamb shoulder dinner",
                                                                            "channel": "Sunday Sauce"}]}}
    for q in ("slow braised lamb shoulder dinner", "braised lamb shoulder dinner", "watch sunday sauce"):
        bad = TL.call(t, "outside_search", {"query": q, "site": "youtube", "limit": 2})
        assert bad.get("is_error") and not sent, q
    ok = TL.call(t, "outside_search", {"query": "braised lamb", "site": "youtube", "limit": 2})
    assert sent == ["braised lamb"] and ok.get("is_error")       # it left; the made-up site found nothing


def test_a_find_already_in_their_library_is_dropped(brain):
    from mvp.brain import tools as TL
    from mvp.tests.test_brain_tools import turn
    t = turn(brain, "anything new to try")
    have = next(it.video_id for it in t.lib.view.items.values() if getattr(it, "video_id", None))
    t.outside = lambda site, q, limit, opts=None: {"status": "ok", "rows": [
        {"title": "One of theirs", "channel": "A", "video_id": have},
        {"title": "A new one", "channel": "B", "video_id": "vidNEW00001"}]}
    r = TL.call(t, "outside_search", {"query": "lemon pasta", "site": "youtube", "limit": 3})
    assert [x["title"] for x in r["sheet"]["items"]] == ["A new one"]


def test_delete_my_data_clears_every_part_of_the_document_and_the_web_yes(brain):
    from mvp.brain import notes as NT
    from mvp.brain import outsideweb as OW
    st = brain["bot"].store
    NT.set_text(st, H, MINE, None, NOW)
    NT.ai_apply(st, H, [{"action": "add", "text": "Likes quick dinners on weeknights", "section": "about"}], NOW)
    st.set_state(OW.ALLOW_STATE.format(h=H), {"on": True})
    st.delete_person_data(H)
    d = NT.load(st, H)
    assert d["lines"] == [] and d["mine"] == "" and d["told"] == [] and not OW.allowed(st, H)
