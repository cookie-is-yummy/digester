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


def test_a_person_on_the_older_consent_is_asked_again_once_a_founder_clears_it(phone):
    """The way in for a phone tester who agreed before the switch named them: a founder clears the stored consent
    (README, the chat core behind a switch). The next text shows the text that names Anthropic, "I agree" stores
    the new version and opens the setup again. The setup ends on an offer; once that is answered, a history question
    is the chat core's."""
    wired, bot, calls = phone
    bot.store.x("UPDATE people SET consent_version=?, consent_at=NULL WHERE handle=?", ("mvp-consent-v1", H))
    out, d = say(wired, bot, calls, OCT_Q, good())
    assert not d or d.get("decision") != "sent", d                # the older consent: today's bot answers
    bot.store.x("UPDATE people SET consent_version=NULL, consent_at=NULL WHERE handle=?", (H,))
    wired["clock"][0] += timedelta(minutes=1)
    out, _d = say(wired, bot, calls, "hi there")
    assert "Anthropic" in "\n".join(out)
    wired["clock"][0] += timedelta(minutes=1)
    say(wired, bot, calls, "I agree")
    assert bot.store.person(H)["consent_version"] == "mvp-consent-v1+anthropic"
    for _ in range(8):                                            # the setup, skipped question by question
        if (bot._onboard(H) or {}).get("step") in (None, "done"):
            break
        wired["clock"][0] += timedelta(minutes=1)
        say(wired, bot, calls, "skip")
    assert (bot._onboard(H) or {}).get("step") in (None, "done")
    now = wired["clock"][0]
    assert bot._live_pending(H, now)["kind"] == "confirm_rule"    # the setup ends on its offer of export reminders
    out, d = say(wired, bot, calls, OCT_Q, good())
    assert d["decision"] == "not_eligible" and d["reason"] == "open" and out, d   # an open offer: today's bot answers
    wired["clock"][0] += timedelta(minutes=1)
    say(wired, bot, calls, "no")
    assert bot._live_pending(H, wired["clock"][0]) is None
    wired["clock"][0] += timedelta(minutes=1)
    out, d = say(wired, bot, calls, OCT_Q, good())
    assert d["site"] == "H1" and d["decision"] == "sent" and "Clip Factory" in "\n".join(out), d


def test_delete_my_data_is_not_a_way_back_in(wired, tmp_path):
    """people.json is read at start and skips anyone on this store's deletion list (core.load_people, PRIV-3), so on
    the real store "delete my data" does not lead to a second consent. (On the console channel: the route of a
    Photon person is deleted before the last line is sent, which is the channel's own open point, DESIGN 35.9.)"""
    import json
    from mvp.tests.test_brain_r36_wire import send
    bot = wired["bot"]
    lib = bot.store.person(H)["library"]
    send(wired, "delete my data", form={"intent": "delete_data"})
    wired["clock"][0] += timedelta(minutes=1)
    send(wired, "YES")
    assert bot.store.person(H) is None and H in bot.store.deleted_handles()
    p = tmp_path / "people.json"
    p.write_text(json.dumps({H: {"name": "Sam", "library": lib, "timezone": "America/New_York"}}))
    assert bot.load_people(str(p)) == 0 and bot.store.person(H) is None
