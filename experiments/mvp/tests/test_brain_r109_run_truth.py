"""mvp109 (the outside review of 15 Dec, fix 1): a run of a rule reads as done only when its own status says so.
An uncertain send reads "unconfirmed", and an email kept as a file is not called sent. Fakes only."""
import json
import sys

from mvp.tests.test_mvp import env  # noqa: F401
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: F401
from mvp.tests.test_brain_r36_wire import wired  # noqa: F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: F401
from mvp.tests.test_brain_r61_app_api import app, call  # noqa: F401
from mvp.tests.test_brain_r62_appstore import req  # noqa: F401
from mvp.tests.test_brain_r69_rules import REMIND, say  # noqa: F401
from mvp.tests.test_brain_r79_runnow import out, run
from mvp.tests.test_slice2 import H


def RP():
    return sys.modules["mvp.appstore.rules_port"]


def row(status, kind="scheduled", n=2):
    return {"id": 7, "at": "2026-11-22T17:00:00+00:00", "status": status, "kind": kind, "n_picks": n}


def test_only_a_status_that_says_done_reads_as_succeeded(app):
    rec = lambda *a, **k: RP().run_record(row(*a, **k), "r1", False)  # noqa: E731
    for st in ("sent", "none_sent", "empty_quiet", "none"):
        assert rec(st)["status"] == "succeeded" and "error" not in rec(st)
    for st in ("error", "send_failed", "missed", "over_cap"):
        assert rec(st)["status"] == "failed" and rec(st)["error"]
    assert "budget" in rec("over_cap")["error"]
    got = rec("unknown")
    assert got["status"] == "unconfirmed" and "not sent again" in got["error"] and "summary" not in got
    assert rec("sending")["status"] == "running" and "summary" not in rec("sending")
    # a status this page was never told of is never good news
    assert rec("something_new")["status"] == "unconfirmed" and rec(None)["status"] == "unconfirmed"
    # a timed run that chose and never sent did not finish; a manual one is put back to "picked" once sent
    assert rec("picked")["status"] == "failed" and rec("picked", kind="manual")["status"] == "succeeded"


def test_sent_is_said_only_of_what_went_and_an_email_kept_as_a_file_is_named(app):
    rec = lambda st, acts=None: RP().run_record(row(st), "r1", False, None, acts)  # noqa: E731
    assert rec("sent")["summary"] == "Sent 2 picks"
    for st in ("none", "none_sent", "empty_quiet"):
        assert "summary" not in rec(st)
    kept = rec("sent", [{"action": "email.send", "status": "outbox"}])["summary"]
    assert "saved as a file" in kept and "not sent" in kept
    assert "handed to the mail provider" in rec("sent", [{"action": "email.send", "status": "done"}])["summary"]
    assert rec("sent", [{"action": "todo.add", "status": "done"}])["summary"] == "Sent 2 picks"


def test_a_manual_send_that_may_have_gone_out_reads_unconfirmed_and_is_not_sent_again(app, monkeypatch):
    from mvp.channels.base import SendUncertain
    say(app, "every monday at 9 remind me to water the cactus", REMIND)
    bot, n = app["bot"], len(out(app))
    seen = []

    def unsure(person, spec, msg, run_id, **_kw):
        seen.append(bot.store.one("SELECT status FROM runs WHERE id=?", (run_id,))["status"])
        raise SendUncertain("timeout")
    real = bot.deliver
    monkeypatch.setattr(bot, "deliver", unsure)
    code, got = run(app)
    assert seen == ["sending"]                                    # marked before the send, as a timed run is
    assert code == 200 and got["run"]["status"] == "unconfirmed" and "summary" not in got["run"], got
    assert "may have gone out" in got["run"]["error"]
    monkeypatch.setattr(bot, "deliver", real)
    assert run(app)[1] == got and len(out(app)) == n              # the same press again: the same run, no send
    page = json.loads(req(app, "GET", "/app/rules/r1/runs")[2])["runs"]
    assert [r["status"] for r in page] == ["unconfirmed"]


def test_a_manual_run_stopped_while_sending_reads_unconfirmed_after_a_restart(app):
    say(app, "every monday at 9 remind me to water the cactus", REMIND)
    bot = app["bot"]
    code, got = run(app)
    assert got["run"]["status"] == "succeeded"
    rid = int(got["run"]["id"][1:])
    assert bot.store.one("SELECT status FROM runs WHERE id=?", (rid,))["status"] != "sending"
    bot.store.x("UPDATE runs SET status='sending' WHERE id=?", (rid,))
    bot.recover()
    page = json.loads(req(app, "GET", "/app/rules/r1/runs")[2])["runs"]
    assert page[0]["status"] == "unconfirmed"


def test_a_slot_they_snoozed_is_not_a_run(app):
    say(app, "every monday at 9 remind me to water the cactus", REMIND)
    bot = app["bot"]
    bot.store.add_run(handle=H, rule_id=1, kind="scheduled", status="snoozed")
    bot.store.add_run(handle=H, rule_id=1, kind="scheduled", status="over_cap")
    page = json.loads(req(app, "GET", "/app/rules/r1/runs")[2])["runs"]
    assert [r["status"] for r in page] == ["failed"]
