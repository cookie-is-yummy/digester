"""mvp102: the pickers offer Opus, Sonnet and Haiku, and Opus runs at Medium at most, enforced on the server."""
from mvp.tests.test_mvp import compose_picks, env  # noqa: F401


def test_opus_is_lowered_to_medium_and_the_record_keeps_what_was_asked(env):
    from mvp import brainwire as BW
    for asked in ("high", "max"):
        got = BW.pick_of({"model": "opus-5.5", "effort": asked})
        assert got["model"] == "claude-opus-5-5" and got["effort"] == "medium"
        assert got["asked"] == {"model": "opus-5.5", "effort": asked}
    assert BW.pick_of({"model": "opus-5.5", "effort": "low"})["effort"] == "low"
    assert BW.pick_of({"model": "opus-5.5", "effort": "medium"})["effort"] == "medium"


def test_opus_with_no_effort_picked_never_runs_above_medium(env, monkeypatch):
    from mvp import brainwire as BW
    monkeypatch.setattr(BW, "EFFORT", "high")
    assert BW.pick_of({"model": "opus-5.5"})["effort"] == "medium"
    monkeypatch.setattr(BW, "EFFORT", "low")
    assert BW.pick_of({"model": "opus-5.5"})["effort"] is None        # the configured one runs: it is within the top


def test_the_other_two_keep_every_effort_and_an_unknown_model_is_untouched(env):
    from mvp import brainwire as BW
    for m in ("sonnet-5.5", "haiku-5.5"):
        assert BW.pick_of({"model": m, "effort": "max"})["effort"] == "max"
    assert BW.pick_of({"model": "fable-5.2", "effort": "max"}) == \
        {"asked": {"model": "fable-5.2", "effort": "max"}, "model": None, "effort": "max"}


def test_the_status_says_which_models_and_each_ones_top(env):
    from mvp import appsettings
    got = appsettings.models()
    assert got["models"] == ["haiku-5.5", "sonnet-5.5", "opus-5.5"] and got["maxEffort"] == {"opus-5.5": "medium"}
