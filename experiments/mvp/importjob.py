"""PROTOTYPE ONLY - mvp72 (step 6 of the plan of 2 Dec; A-038, Proposed): an import as one job of stages, each with
its progress, its cost and its time.

What was there: refresh.py imports an export, builds its search vectors and switches the person to the new library.
The later steps were run by hand, one command each: video details, the reading of each video, the privacy read, the
themes build. Here they run after the switch, in order, as stages of the same job:

    upload      the files were received                              refresh.py
    read        the export is parsed into a library; kept items carried over
    vectors     the search vectors are built (paid; capped)
    switch      the person now uses the new library
    video_info  each YouTube video's public details and length       videoinfo.py, lengths.py (quota only)
    video_text  one AI reading per video worth one                   videotext.py (paid; A-024 step 2)
    privacy     a small model reads what the word list picks         privacyread.py (paid; A-027)
    themes      themes found and named                               themes.py (paid: the names)
    sessions    sessions estimated from the export's own times       sessions.py (free; A-038)

The first four are the import: they fail it, as before. The other five never do: each catches its own error, says in a
few words why it was skipped, and leaves the person on a library that answers. Each one skips what is already done, so
a job cut off by a stop is simply run again (Refresher.resume).

A stage's row holds counts, dollars, seconds and a short note from a fixed list. Never a title, a caption or a name.
"""
import os
import sys
import time

from . import config, llm

STAGES = (("upload", "Receiving your file"), ("read", "Reading the export"), ("vectors", "Building the search"),
          ("switch", "Switching to the new library"), ("video_info", "Getting video details"),
          ("video_text", "Reading what each video is about"), ("privacy", "Checking for private topics"),
          ("themes", "Finding your themes"), ("sessions", "Estimating your sessions"))
IMPORT_STAGES = ("upload", "read", "vectors", "switch")       # these fail the import
LATER_STAGES = ("video_info", "video_text", "privacy", "themes", "sessions")
LABEL = dict(STAGES)
# A paid later stage stops before its cap. The cap follows the stage's own estimate (the founder, 3 Dec: "paid
# stages should have a higher cap according to their estimates"): the estimate and a margin, never under the floor
# below, never over the room the total budget has left. The vectors' cap (config.IMPORT_CAP_USD) is not this: it
# refuses an import whose estimate is over it, so it cannot follow the estimate.
TEXT_CAP_USD = float(os.environ.get("MVP_IMPORT_TEXT_CAP_USD", "1.00"))        # the floor for one import's readings
PRIVACY_CAP_USD = float(os.environ.get("MVP_IMPORT_PRIVACY_CAP_USD", "1.00"))  # the floor for its privacy read
CAP_MARGIN = float(os.environ.get("MVP_IMPORT_CAP_MARGIN", "1.25"))            # an estimate is rough: a quarter over


def stage_cap(floor, estimate, room):
    """The dollars a paid stage may spend: its estimate with the margin, at least `floor`, at most `room`."""
    return round(max(0.0, min(max(floor, float(estimate or 0.0) * CAP_MARGIN), room)), 4)


def later_on():
    """MVP_IMPORT_STAGES=0: an import ends at the switch, as before mvp72 (the later steps are run by hand)."""
    return os.environ.get("MVP_IMPORT_STAGES", "1").strip().lower() not in ("0", "off", "false", "no")


# mvp87 (app-branch P-B3): a stage's note is shown to the person as it is, after "Skipped:" or "Stopped:". The short
# reasons the stages raise are worded for them here; the rest already are.
STOPPED = "something went wrong on our side"
SAID = {
    "no consent to Anthropic": "you have not agreed to send this to Anthropic yet",
    "no YouTube key is set": "YouTube details are not set up on this server",
    "no key is set for the readings": "the readings are not set up on this server",
    "no Claude key is set": "the assistant is not set up on this server",
    "not set up on this server": "this step is not set up on this server",
    "the privacy read is turned off": "the private-topic check is turned off",
}


def said(why):
    return SAID.get(why, why)


class Skip(Exception):
    """A stage that has nothing to do or may not run: its row says why, in the words given (a fixed phrase)."""


class Job:
    """The stage rows of one import. Every call writes at once, so a reader sees it as it happens."""

    def __init__(self, store, import_id, handle):
        self.store, self.id, self.handle = store, import_id, handle
        self.t = {}

    def _put(self, stage, **f):
        try:
            self.store.stage_put(self.id, self.handle, stage, **f)
        except Exception as e:  # noqa: BLE001 - progress is a note beside the import, never a reason for it to fail
            print(f"import stage note failed: {type(e).__name__}", file=sys.stderr)

    def plan(self, later=True):
        for name, _ in STAGES:
            if later or name in IMPORT_STAGES:
                self._put(name, status="pending")

    def begin(self, stage, total=None, estimate=None):
        self.t[stage] = time.time()
        self._put(stage, status="running", total=total, estimate_usd=estimate, started_at=self.t[stage], note=None)

    def progress(self, stage, done, total=None):
        f = {"done": int(done)}
        if total is not None:
            f["total"] = int(total)
        self._put(stage, **f)

    def end(self, stage, status="done", note=None, cost=None, done=None, total=None):
        f = {"status": status, "note": note, "seconds": round(time.time() - self.t.get(stage, time.time()), 1)}
        if cost is not None:
            f["cost_usd"] = round(float(cost), 6)
        if done is not None:
            f["done"] = int(done)
        if total is not None:
            f["total"] = int(total)
        self._put(stage, **f)

    def close(self, why):
        """The import ended before its last stage: the one running failed, and those not begun never will."""
        for name, row in self.store.stages(self.id).items():
            if row["status"] == "running":
                self.end(name, "failed", note=why)
            elif row["status"] == "pending":
                self._put(name, status="skipped", note=why)


class Ctx:
    """What a later stage is given: the library, the person, a way to report progress, and the budget check."""

    def __init__(self, bot, job, stage, person, lib):
        self.bot, self.job, self.stage, self.person, self.lib = bot, job, stage, person, lib
        self.handle = person["handle"]

    def progress(self, done, total=None):
        self.job.progress(self.stage, done, total)

    def estimate(self, usd):
        self.job._put(self.stage, estimate_usd=round(float(usd), 4))

    def room(self, usd, claude=False):
        """Refuses a paid stage the budget has no room for, before its first request. -> the dollars the total
        budget has left (the stage's own cap is never above it)."""
        self.estimate(usd)
        if claude:
            left = config.CLAUDE_CAP_USD - llm.spent_claude()
            if usd > left:
                raise Skip("the Claude budget has no room for it")
            return left
        libs = [p["library"] for p in self.bot.store.q("SELECT library FROM people")]
        left = config.TOTAL_CAP_USD - llm.spent_total(libs)
        if usd > left:
            raise Skip("the budget has no room for it")
        return left


def _quiet(_line):
    pass


class Ticking:
    """While a stage's own job runs, its progress is read every few seconds from what that job has written so far
    (`count()` -> items done), so the row moves and does not jump from nothing to all at the end."""

    def __init__(self, ctx, count, total, every=None):
        import threading
        self.ctx, self.count, self.total = ctx, count, total
        self.every = float(os.environ.get("MVP_IMPORT_TICK_SECONDS", "5")) if every is None else every
        self.stop = threading.Event()
        self.thread = threading.Thread(target=self._loop, daemon=True, name="import-progress")

    def _loop(self):
        while not self.stop.wait(self.every):
            try:
                self.ctx.progress(max(0, min(self.total, int(self.count()))), self.total)
            except Exception:  # noqa: BLE001 - a count that could not be read is simply not shown this time
                pass

    def __enter__(self):
        self.thread.start()
        return self

    def __exit__(self, *exc):
        self.stop.set()
        self.thread.join(timeout=10)
        return False


NO_GOOGLE = "no consent to Google"


def google_ok(ctx):
    """The two video stages send to Google: public video ids to YouTube's API, and each video's public text to
    Gemini (A-024). The consent text names Google only in the sentence about asking a video (videoask.consent_note),
    so they run for a person who was shown that sentence, or where the founders say every person here was told
    (MVP_IMPORT_GOOGLE=1). Otherwise the stage is skipped and says why."""
    if os.environ.get("MVP_IMPORT_GOOGLE", "").strip() == "1":
        return
    if ctx.person.get("consent_version") and ctx.bot.store.get_state(f"consent_video:{ctx.handle}"):
        return
    raise Skip(NO_GOOGLE)


# ---------------------------------------------------------------- the later stages, as they run for real
def run_video_info(ctx):
    from . import lengths as L
    from . import videoinfo as VI
    from .settings import secret
    p = VI.plan(ctx.lib)
    if not p["videos"]:
        raise Skip("no YouTube videos in this library")
    if not secret(config.YOUTUBE_KEY_ENV):
        raise Skip("no YouTube key is set")
    google_ok(ctx)
    ctx.progress(p["already_fresh"], p["videos"])
    with Ticking(ctx, lambda: VI.plan(ctx.lib)["already_fresh"], p["videos"]):
        VI.run(ctx.lib, log=_quiet)
    try:
        VI.run_channels(log=_quiet)                    # public subscriber counts: what the readings' filter reads
    except Exception as e:  # noqa: BLE001 - the filter then skips no channel for its size
        print(f"import: channel counts not read ({type(e).__name__})", file=sys.stderr)
    L.run(ctx.lib, log=_quiet)                         # the lengths the history answers and the sessions use
    left = VI.plan(ctx.lib)
    return {"done": left["already_fresh"], "total": left["videos"], "cost": 0.0}


def run_video_text(ctx):
    from . import videotext as VT
    pick = {"min_seconds": VT.MIN_SECONDS, "min_views": VT.MIN_VIEWS, "min_subscribers": VT.MIN_SUBSCRIBERS,
            "top": None}
    p = VT.plan(ctx.lib, pick=pick)
    if not p["to_read"]:
        raise Skip("nothing new to read")
    if VT.missing_keys():
        raise Skip("no key is set for the readings")
    google_ok(ctx)
    cap = stage_cap(TEXT_CAP_USD, p["est_total_usd"], ctx.room(p["est_total_usd"]))
    ctx.progress(0, p["to_read"])
    with Ticking(ctx, lambda: p["to_read"] - VT.plan(ctx.lib, pick=pick)["to_read"], p["to_read"]):
        r = VT.run(ctx.lib, cap=cap, pick=pick, log=_quiet)
    cost = float(r.get("cost_usd") or 0.0)
    # its calls are already on the MVP ledger (lib/ai.py writes each one): nothing is logged again here
    left = VT.plan(ctx.lib, pick=pick)["to_read"]
    return {"done": p["to_read"] - left, "total": p["to_read"], "cost": cost,
            "note": "stopped at its cost cap" if left and (r.get("stopped_at_cap") or cost >= cap * 0.9) else None}


def run_privacy(ctx):
    from . import privacyread as PR
    from .libview import LibraryView
    if not PR.on():
        raise Skip("the privacy read is turned off")
    if "+anthropic" not in str(ctx.person.get("consent_version") or ""):
        raise Skip("no consent to Anthropic")          # the reading goes to Claude: only with their yes to it
    if not (os.environ.get("DIGESTER_ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_API_KEY")):
        raise Skip("no Claude key is set")             # else it would ask until three parts in a row had failed
    tz = ctx.person.get("timezone") or "UTC"
    view = LibraryView(ctx.lib)
    n = len(PR.todo(view, tz))
    if not n:
        raise Skip("nothing new to read")
    cap = stage_cap(PRIVACY_CAP_USD, PR.estimate(n), ctx.room(PR.estimate(n), claude=True))
    ctx.progress(0, n)
    with Ticking(ctx, lambda: n - len(PR.todo(view, tz)), n):
        row = PR.run(view, cap=cap, tz=tz, log=_quiet)
    note = {"cap": "stopped at its cost cap", "failing": "stopped: the requests kept failing"}.get(row.get("stopped"))
    return {"done": row.get("read") or 0, "total": n, "cost": row.get("cost_usd") or 0.0, "note": note}


def run_themes(ctx):
    from . import themes as TH
    st = TH.status(ctx.lib)
    if not any("themes build" in str(x) for x in st.get("problems") or []):
        raise Skip("already built for this library")
    try:
        meta = TH.build(ctx.lib, person=ctx.handle, log=_quiet)
    except RuntimeError as e:
        raise Skip("too few watched items to find themes" if "too few" in str(e) else
                   "this library has no search vectors") from None
    return {"done": meta.get("items_clustered"), "total": meta.get("items_clustered"),
            "cost": meta.get("name_cost_usd") or 0.0}


def run_sessions(ctx):
    from . import sessions as SES
    meta = SES.build(ctx.lib, ctx.person.get("timezone") or "UTC")
    return {"done": meta["sessions"], "total": meta["sessions"], "cost": 0.0}


def default_stages():
    return {"video_info": run_video_info, "video_text": run_video_text, "privacy": run_privacy,
            "themes": run_themes, "sessions": run_sessions}


def run_later(bot, job, handle, lib, stages, only=None):
    """The later stages, in order. Each one alone: a stage that fails or is skipped never stops the next, and none
    changes the import. The person's lock is held only to look, never while a stage works."""
    for name in LATER_STAGES:
        if only is not None and name not in only:
            continue
        with bot.lock_for(handle):
            person = bot.store.person(handle)
            if person is None:                       # they asked for their data to be deleted: nothing more is done
                return
            same = os.path.abspath(person["library"] or "") == os.path.abspath(lib)
        if not same:
            job._put(name, status="skipped", note="a newer library replaced this one")
            continue
        fn = stages.get(name)
        if fn is None:
            job._put(name, status="skipped", note=said("not set up on this server"))
            continue
        job.begin(name)
        try:
            got = fn(Ctx(bot, job, name, person, lib)) or {}
            job.end(name, "done", note=got.get("note"), cost=got.get("cost"), done=got.get("done"),
                    total=got.get("total"))
        except Skip as e:
            job.end(name, "skipped", note=said(str(e))[:80])
        except Exception as e:  # noqa: BLE001 - the type only; the library still answers without this stage
            # mvp87 (app-branch P-B3): the person is told in plain words; the exception's name is the operator's
            job.end(name, "failed", note=STOPPED)
            print(f"import stage {name}: {type(e).__name__}", file=sys.stderr)


# ---------------------------------------------------------------- what the app reads
def view(store, handle, limit=5):
    """The person's last imports, newest first, each with its stages in order."""
    import json
    out = []
    for r in store.imports_of(handle, limit):
        if r["status"] == "trimmed":      # mvp103: a delete by date wrote that library; it is no import
            continue
        rows = store.stages(r["id"])
        stages = []
        for name, label in STAGES:
            s = rows.get(name)
            if s is None:
                continue
            one = {"id": name, "label": label, "status": s["status"]}
            for k, key in (("done", "done"), ("total", "total"), ("estimate_usd", "estimateUsd"),
                           ("cost_usd", "costUsd"), ("seconds", "seconds"), ("note", "note")):
                if s.get(k) is not None:
                    one[key] = s[k]
            if s["status"] == "running" and s.get("started_at"):
                one["seconds"] = round(max(0.0, time.time() - s["started_at"]), 1)
            stages.append(one)
        try:
            sources = [k for k, n in (json.loads(r.get("sources") or "{}")).items() if n and k != "refused"]
        except ValueError:
            sources = []
        later = [s for s in stages if s["id"] in LATER_STAGES]
        working = r["status"] == "running" or any(s["status"] in ("running", "pending") for s in later)
        one = {"id": f"i{r['id']}", "at": r.get("at"), "status": r["status"], "working": bool(working),
               "sources": sources, "stages": stages,
               "costUsd": round(sum(s.get("costUsd") or 0.0 for s in stages), 4)}
        if r["status"] == "done":
            one["newItems"] = _new(r)
        out.append(one)
    return out


def _new(r):
    import json
    try:
        return sum(int(v) for v in (json.loads(r.get("new_counts") or "{}")).values())
    except (ValueError, TypeError):
        return 0
