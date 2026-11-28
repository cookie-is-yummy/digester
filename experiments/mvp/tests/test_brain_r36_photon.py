"""mvp36 after the merge of the Photon channel (DESIGN 35.9): the wired chat core's answer goes out through
channels/photon.py as plain text, the way a tester's phone gets it. Made-up library, made-up messages, the fake
provider, the fake interpreter and a fake Photon caller only: no model call, no network, no money."""
import base64
import os
import sys
from datetime import timedelta

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
from mvp.tests.test_mvp import env  # noqa: E402,F401  (fixtures)
from mvp.tests.test_brain_tools import NOW, brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_slice2 import H  # noqa: E402
from mvp.tests.test_brain_r36_wire import wired, good, P, OCT_Q, NO_MODEL  # noqa: E402,F401


@pytest.fixture()
def phone(wired, monkeypatch):
    """The wired bot on the Photon channel, with a fake caller and the person's conversation already known."""
    monkeypatch.setenv("PHOTON_PROJECT_ID", "pho_prj_madeup")
    monkeypatch.setenv("PHOTON_WEBHOOK_SECRET", "whsec_" + base64.b64encode(b"made-up-signing-key-0123456789ab").decode())
    from mvp.channels import photon as PH
    calls = []

    def caller(method, path, body=None, idem=None):
        calls.append(body)
        return {"id": f"out_{len(calls)}", "status": "accepted"}
    bot = wired["bot"]
    ch = PH.PhotonChannel(bot.store, port=0, caller=caller)
    bot.store.set_state(PH.ROUTE.format(h=H), {"spaceId": "spc_1", "senderId": "usr_bot"})
    old = bot.channel
    bot.channel = ch
    yield wired, bot, calls
    bot.channel = old
    ch.close()


def say(wired, bot, calls, text, script=None, form=NO_MODEL):
    bot.brain_provider = P().FakeProvider([list(s) if isinstance(s, list) else s for s in (script or [])])
    wired["state"]["answers"]["mvp_interpret"] = lambda u: form
    n = len(calls)
    bot.on_message(H, text)
    return [c["content"]["text"] for c in calls[n:]], getattr(bot._tl, "brain_last", None)


def test_a_chat_core_answer_goes_out_through_photon_as_text(phone):
    wired, bot, calls = phone
    out, d = say(wired, bot, calls, OCT_Q, good())
    assert d["site"] == "H1" and d["decision"] == "sent", d
    text = "\n".join(out)
    assert "Clip Factory" in text and "61" in text and "[r1" not in text     # the cite marks never reach the phone
    assert all(c["spaceId"] == "spc_1" and c["content"]["type"] == "text" for c in calls)
    wired["clock"][0] += timedelta(minutes=1)
    out, d = say(wired, bot, calls, "and pan theory?", good(), {"intent": "follow_up", "question": "and pan theory?"})
    assert d["site"] == "H2" and d["decision"] == "sent" and out, d


def test_a_declined_turn_on_photon_gets_todays_reply(phone):
    wired, bot, calls = phone
    out, d = say(wired, bot, calls, OCT_Q, [P().ProviderError("x")])
    assert d["decision"] == "declined" and out and "October" in "\n".join(out)   # today's history answer


def test_the_consent_on_photon_names_anthropic_for_a_switched_on_person(phone):
    wired, bot, calls = phone
    bot.store.set_consent(H, None)
    out, _d = say(wired, bot, calls, "hi there")
    assert "Anthropic" in "\n".join(out) and "training" not in "\n".join(out)
    wired["clock"][0] += timedelta(minutes=1)
    say(wired, bot, calls, "I agree")
    assert bot.store.person(H)["consent_version"] == "mvp-consent-v1+anthropic"
