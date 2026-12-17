"""mvp102: a search inside a scroll session is stopped by naming the session in the cancel's body."""
import json

from mvp.tests.test_mvp import compose_picks, env  # noqa: F401
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: F401
from mvp.tests.test_brain_r61_app_api import SAVES_Q, app, call, chat, events, feed, ga, script, tu  # noqa: F401


def test_a_search_in_a_session_is_stopped_by_its_sessions_id_only(app):
    asked = []
    sid = "s_test_session_1"

    def first(messages):
        asked.append(call(app, "/app/feed-search/cancel", {}))                          # no session named
        asked.append(call(app, "/app/feed-search/cancel", {"sessionId": "s_another"}))  # another session
        asked.append(call(app, "/app/feed-search/cancel", {"sessionId": "../../x"}))    # not an id
        asked.append(call(app, "/app/feed-search/cancel", {"sessionId": sid}))
        return [tu("search", {"query": "watercolor portrait lesson", "limit": 6})]
    script(app, [first, [tu("grade_links", {"grades": []})]])
    code, _h, text = call(app, "/app/feed-search", {"query": SAVES_Q, "sessionId": sid,
                                                    "options": {"includeOutside": False}})
    assert [json.loads(a[2])["cancelled"] for a in asked] == [False, False, False, True]
    assert not (json.loads(text).get("items") or [])
    assert json.loads(call(app, "/app/feed-search/cancel", {"sessionId": sid})[2]) == {"cancelled": False}   # late
