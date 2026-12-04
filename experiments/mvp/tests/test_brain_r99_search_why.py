"""mvp99: a feed search the chat core was never asked for says why, in words the person can act on."""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
EXP = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, EXP)

from mvp.tests.test_mvp import compose_picks, env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: E402,F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: E402,F401
from mvp.tests.test_brain_r61_app_api import app, call  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402


def test_a_person_who_has_not_agreed_is_told_to_agree_in_a_chat(app):
    app["bot"].store.set_consent(H, "mvp-consent-v1")              # agreed to the text that does not name Anthropic
    code, _h, text = call(app, "/app/feed-search", {"query": "watercolor", "options": {}})
    assert code == 503 and json.loads(text)["error"].startswith("Search needs your agreement first.")


def test_any_other_miss_keeps_the_plain_line(app):
    assert app["ch"]._why_no_search() == "The search could not run just now. Try again."
