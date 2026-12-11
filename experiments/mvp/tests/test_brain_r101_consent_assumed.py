"""mvp101 (A-053): with MVP_CONSENT_ASSUMED=1 the people this server lists are taken to have agreed; without it the
consent text is asked for as before, and an assumed agreement is cleared."""
from mvp.tests.test_mvp import compose_picks, env, last  # noqa: F401

H = "+15550001"


def _unagreed(env):
    env["bot"].store.x("UPDATE people SET consent_version=NULL, consent_at=NULL")
    return env["bot"]


def test_the_default_still_asks_for_the_agreement(env, monkeypatch):
    monkeypatch.delenv("MVP_CONSENT_ASSUMED", raising=False)
    bot = _unagreed(env)
    assert bot.assume_consent() == 0 and bot.store.person(H)["consent_version"] is None
    from mvp import texts as T
    bot.on_message(H, "what did I save about pasta")
    assert last(env["ch"]) == T.consent(H)                         # the consent text, not an answer
    assert bot.store.person(H)["consent_version"] is None          # a question is not a yes
    assert not bot.store.q("SELECT handle FROM people WHERE consent_version IS NOT NULL AND paused=0")


def test_with_the_switch_every_listed_person_is_stored_as_agreed_and_marked(env, monkeypatch):
    from mvp import config
    monkeypatch.setenv("MVP_CONSENT_ASSUMED", "1")
    bot = _unagreed(env)
    assert bot.assume_consent() == 1
    v = bot.store.person(H)["consent_version"]
    assert v.endswith(config.ASSUMED) and "+anthropic" in v      # the chat core's and the privacy read's gate
    assert bot.store.person(H)["consent_at"]
    # the importer's gate is SQL: the person is now among those whose inbox is read
    assert [r["handle"] for r in bot.store.q("SELECT handle FROM people WHERE consent_version IS NOT NULL AND paused=0")] == [H]
    assert bot.assume_consent() == 0                              # said once


def test_loading_people_applies_it(env, monkeypatch):
    monkeypatch.setenv("MVP_CONSENT_ASSUMED", "1")
    bot = _unagreed(env)
    bot.load_people()
    assert bot.store.person(H)["consent_version"].endswith("+assumed")


def test_with_the_switch_no_consent_text_is_sent_and_no_setup_is_begun(env, monkeypatch):
    from mvp import texts as T
    monkeypatch.setenv("MVP_CONSENT_ASSUMED", "1")
    bot = _unagreed(env)
    bot.assume_consent()
    from mvp.tests.test_mvp import pasta_spec
    env["state"]["answers"]["mvp_interpret"] = lambda u: {"intent": "ask", "spec": pasta_spec({"type": "now"})}
    env["state"]["answers"]["mvp_compose"] = compose_picks({"id": "itm_a", "why": "pasta"})
    bot.on_message(H, "pasta ideas?")
    sent = [m[2] for m in env["ch"].outbox]
    assert sent and not any(T.CONSENT[:40] in m or m == T.CONSENT_AGAIN for m in sent)
    assert "mvp_interpret" in env["calls"]                        # the message was read as a request
    assert not bot.store.get_state(f"consent_shown:{H}")


def test_the_gates_that_read_the_person_pass(env, monkeypatch):
    monkeypatch.setenv("MVP_CONSENT_ASSUMED", "1")
    bot = _unagreed(env)
    bot.assume_consent()
    from mvp.mcp_server import Refused  # noqa: F401 - the module loads; its gate reads the same column
    person = bot.store.person(H)
    assert person["consent_version"] and not person["paused"]     # handler's rule route, the app's Google yes, MCP


def test_turning_the_switch_off_brings_the_gate_back_and_keeps_a_real_yes(env, monkeypatch, tmp_path):
    monkeypatch.setenv("MVP_CONSENT_ASSUMED", "1")
    bot = _unagreed(env)
    bot.store.upsert_person("+15550002", "Real", str(env["lib"]), "UTC")
    bot.store.set_consent("+15550002", "mvp-consent-v1+anthropic")
    assert bot.assume_consent() == 1
    monkeypatch.delenv("MVP_CONSENT_ASSUMED")
    assert bot.assume_consent() == 1
    assert bot.store.person(H)["consent_version"] is None and bot.store.person(H)["consent_at"] is None
    assert bot.store.person("+15550002")["consent_version"] == "mvp-consent-v1+anthropic"


# ---------- the gate the founder met: the chat core's own check (brainwire.not_eligible) ----------
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: E402,F401
from mvp.tests.test_brain_r36_wire import H as WH, wired  # noqa: E402,F401


def test_the_chat_core_is_not_held_back_for_consent_or_an_open_setup(wired, monkeypatch):
    from mvp import brainwire
    bot = wired["bot"]
    bot.brain_provider = object()
    bot.store.x("UPDATE people SET consent_version=NULL, consent_at=NULL")
    now = bot.clock()
    assert brainwire.not_eligible(bot, bot.store.person(WH), now) == "consent"      # the default: it is asked for
    monkeypatch.setenv("MVP_CONSENT_ASSUMED", "1")
    bot._set_onboard(WH, "read", now)             # a setup question left open from an agreement typed before
    assert bot.assume_consent() == 2
    assert bot._onboard(WH)["step"] == "done"
    assert brainwire.not_eligible(bot, bot.store.person(WH), now) is None
    monkeypatch.delenv("MVP_CONSENT_ASSUMED")
    bot.assume_consent()
    assert brainwire.not_eligible(bot, bot.store.person(WH), now) == "consent"      # and it comes back


def test_a_real_agreement_with_an_open_setup_has_it_closed_only_with_the_switch(wired, monkeypatch):
    from mvp import brainwire
    bot = wired["bot"]
    bot.brain_provider = object()
    now = bot.clock()
    bot._set_onboard(WH, "contact", now)
    monkeypatch.delenv("MVP_CONSENT_ASSUMED", raising=False)
    assert bot.assume_consent() == 0 and brainwire.not_eligible(bot, bot.store.person(WH), now) == "open"
    monkeypatch.setenv("MVP_CONSENT_ASSUMED", "1")
    v = bot.store.person(WH)["consent_version"]
    assert bot.assume_consent() == 1 and bot.store.person(WH)["consent_version"] == v
    assert brainwire.not_eligible(bot, bot.store.person(WH), now) is None
