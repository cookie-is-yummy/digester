"""Live harness: the search-loop backend's app routes with its test fakes, held open for a browser to drive.
Made-up library and fake model only (the backend's own test fixtures). Writes the port to $HARNESS_PORT_FILE and
runs until $HARNESS_STOP_FILE exists."""
import os, sys, threading, time, json
EXP = os.environ["HARNESS_EXP"]
sys.path.insert(0, EXP)
from mvp.tests.test_mvp import env  # noqa: F401
from mvp.tests.test_brain_tools import brain, built, no_real_keys  # noqa: F401
from mvp.tests.test_brain_r36_wire import P, ga, tu, wired  # noqa: F401
from mvp.tests.test_brain_r41_doc import smart  # noqa: F401
from mvp.tests.test_brain_r38_search import ASK, LEAD, backend
from mvp.tests.test_slice2 import H


class Forever(list):
    """A script that never ends: each request is answered by `step`."""
    def __init__(self, step):
        super().__init__([step])
        self.step = step
    def pop(self, i=-1):
        return self.step
    def __len__(self):
        return 1


def step(messages):
    last = messages[-1] if messages else {}
    content = last.get("content") if isinstance(last, dict) else None
    text = json.dumps(messages[:1])
    if isinstance(content, list) and any(isinstance(b, dict) and b.get("type") == "tool_result" for b in content):
        if "slow" in text:
            time.sleep(float(os.environ.get("HARNESS_SLOW_S", "8")))
        return [ga(LEAD)]
    return [tu("search", {"query": "watercolor ideas"})]


def fake_refresher(bot):
    """An import job with made-up stages that move over about ten seconds: rows only; the library is left as it is.
    A file whose name holds "takeout" is a YouTube export; one whose name holds "refuse" is not an export."""
    from mvp import config, importjob as IJ
    from mvp.refresh import Refresher, _add_import

    def slow(name, n=4, est=None, cost=None, skip=None):
        def fn(ctx):
            if est is not None:
                ctx.estimate(est)
            if skip:
                time.sleep(0.6)
                raise IJ.Skip(skip)
            for i in range(n):
                ctx.progress(i, n)
                time.sleep(0.5)
            return {"done": n, "total": n, "cost": cost}
        return fn

    stages = {"video_info": slow("video_info", 6), "video_text": slow("video_text", 5, est=0.04, cost=0.031),
              "privacy": slow("privacy", skip="no consent to Anthropic"), "themes": slow("themes", 3, cost=0.002),
              "sessions": slow("sessions", 2)}

    class Fake(Refresher):
        def import_files(self, handle, files, now=None):
            store = self.bot.store
            person = store.person(handle)
            names = " ".join(os.path.basename(f).lower() for f in files)
            source = "youtube" if "takeout" in names else "instagram"
            for f in files:
                os.remove(f)
            row = {"handle": handle, "at": time.strftime("%Y-%m-%dT%H:%M:%S+00:00", time.gmtime()), "status": "running",
                   "sources": json.dumps({source: 1, "refused": 0}), "library": person["library"]}
            row["id"] = _add_import(store, row)
            job = IJ.Job(store, row["id"], handle)
            job.plan(later=True)
            for name in IJ.IMPORT_STAGES:
                job.begin(name, total=3 if name == "read" else None, estimate=0.012 if name == "vectors" else None)
                time.sleep(0.7)
                if name == "read" and "refuse" in names:
                    job.close(IJ_WHY["refused"])
                    _add_import(store, dict(row, status="refused"))
                    return row
                job.end(name, cost=0.0118 if name == "vectors" else None, done=3 if name == "read" else None)
            _add_import(store, dict(row, status="done", new_counts=json.dumps({source: 3})))
            IJ.run_later(self.bot, job, handle, person["library"], self.stages)
            return row

    from mvp.refresh import IJ_WHY
    config.INBOX_MINUTES = 0
    return Fake(bot, prepare=lambda lib, cap: {"ok": True}, background=True, settle_seconds=0, stages=stages)


def test_live(smart, monkeypatch):
    from mvp.channels.app import AppChannel
    from mvp.runtime import Runtime
    monkeypatch.setenv("MVP_APP_API", "1")
    monkeypatch.setenv("MVP_APP_HANDLE", H)
    bot = smart["bot"]
    backend(smart)
    ch = AppChannel(port=int(os.environ.get("HARNESS_PORT", "0")), serve=True)
    ch.attach(bot)
    # A feed search whose words hold "slow" takes as long as a slow chat turn, so a session can be left and reopened mid-search.
    search = ch.app_search
    def app_search(person, text, *a, **k):
        if "slow" in text:
            time.sleep(float(os.environ.get("HARNESS_SLOW_S", "8")))
        return search(person, text, *a, **k)
    ch.app_search = app_search
    bot.channel = ch
    bot.refresher = fake_refresher(bot)
    ch.ready = True
    rt = Runtime(bot, ch, workers=0, join_seconds=0)
    stop = threading.Event()
    def loop():
        while not stop.is_set():
            rt.step()
            stop.wait(0.02)
    t = threading.Thread(target=loop, daemon=True)
    t.start()
    smart["state"]["answers"]["mvp_interpret"] = lambda u: ASK
    bot.brain_provider = P().FakeProvider(Forever(step))
    open(os.environ["HARNESS_PORT_FILE"], "w").write(str(ch.port))
    stopfile = os.environ["HARNESS_STOP_FILE"]
    while not os.path.exists(stopfile):
        time.sleep(0.5)
    stop.set(); t.join(timeout=5); ch.close()
