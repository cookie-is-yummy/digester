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
        if "final essay" in text:   # A-058: a goal stated, nothing asked for: the made-up model fills `suggest`
            return [ga(LEAD, suggest={"kind": "repeat", "about": "inspiration for my upcoming final essay",
                                      "every": "day", "on": None, "until": "2026-12-18"})]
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


def digest_step(messages):
    """The digest's made-up model: one checked sentence of each kind, built from the cells it was shown, after a
    pause so the app's "writing" state can be seen. The session is the JSON between <result> tags (digest prompt v2,
    which no longer shows the sitting's minutes)."""
    time.sleep(float(os.environ.get("HARNESS_DIGEST_S", "1.5")))
    sheet = None
    def walk(v):
        nonlocal sheet
        if sheet is not None:
            return
        if isinstance(v, str) and "<result>" in v and '"sheet"' in v:
            try:
                got = json.loads(v[v.index("<result>") + 8:v.rindex("</result>")])
            except ValueError:
                return
            if isinstance(got, dict) and isinstance(got.get("sheet"), dict):
                sheet = got["sheet"]
        elif isinstance(v, dict):
            for x in v.values():
                walk(x)
        elif isinstance(v, (list, tuple)):
            for x in v:
                walk(x)
    walk(messages)
    if not sheet or not sheet.get("items"):
        return [tu("write_digest", {"title": "A sitting", "overview": [], "stood_out": [], "so_what": []})]
    first = sheet["items"][0]
    over = f'This sitting began with "{first["title"]}"[r1.items[0]].'
    stood = f'You opened "{first["title"]}"[r1.items[0]]' + (f' from {first["channel"]}[r1.items[0].channel].'
                                                            if first.get("channel") else ".")
    so = f'"{first["title"]}"[r1.items[0]] is the place to pick up again.'
    return [tu("write_digest", {"title": "What this sitting held", "overview": [over], "stood_out": [stood],
                                "so_what": [so]})]


def interpret(user):
    """The made-up interpreter (page 7, Rules): "remind me to …" is a reminder, "send me …" a rule over the library
    (watercolor ideas, three at a time), anything else a question, as before. The time is the editor's, not this."""
    import re
    text = str(user)
    low = text.lower()
    if "remind me to " in low:
        what = re.split(r"[\"\\\n]", text[low.index("remind me to ") + len("remind me to "):])[0].strip(" .") or "do it"
        return {"intent": "new_rule", "spec": {"when": {"type": "schedule", "times": ["07:00"]},
                                               "content": {"source": "note", "text": what}}}
    if "send me " in low:
        return {"intent": "new_rule", "spec": {"when": {"type": "schedule", "times": ["07:00"]},
                                               "content": {"goal": "watercolor ideas", "searches": ["watercolor"],
                                                           "count": 3}}}
    return ASK



# The board's three helpers (page 8; search-loop A-048, off without MVP_BOARD_AGENTS=1): made-up models that read
# what they're sent. The router: "find …" is a search, a question is a question, anything else a change. The ask
# helper answers one plain sentence about the first thing it's shown; the change helper frames the first two.
def _tagged(messages, tag):
    import re
    last = messages[-1]["content"]
    text = last if isinstance(last, str) else " ".join(b.get("text", "") for b in last if isinstance(b, dict))
    m = re.search(rf"<{tag}>\n(.*?)\n</{tag}>", text, re.S)
    return json.loads(m.group(1)) if m else None


def web_need_step(messages):
    """A-062: the made-up small model behind the "Allow web search" card: yes for the one made-up question."""
    return [P().tool_use("web_need", {"needs_web": "tallest mountain" in json.dumps(messages)})]


def board_route_step(messages):
    prompt = str((_tagged(messages, "request") or {}).get("prompt") or "")
    low = prompt.lower().strip()
    if low.startswith(("find ", "show ", "search ")):
        form = {"agent": "search", "text": prompt.split(" ", 1)[1]}
    elif low.endswith("?"):
        form = {"agent": "ask", "text": prompt}
    else:
        form = {"agent": "change", "text": prompt}
    return [P().tool_use("route", form)]


def _refs(messages):
    return [i["ref"] for i in ((_tagged(messages, "board") or {}).get("items") or []) if isinstance(i, dict) and i.get("ref")]


def board_ask_step(messages):
    refs = _refs(messages)
    return [P().tool_use("answer", {"sentences": [{"text": "This is the first thing on your board.", "refs": refs[:1]}]})]


def board_change_step(messages):
    refs = _refs(messages)
    said = json.dumps(messages, default=str).lower()
    board = _tagged(messages, "board") or {}
    asked = str(_tagged(messages, "request") or "").lower()
    frames = [i["ref"] for i in board.get("items") or [] if i.get("kind") == "frame"]
    notes = [i["ref"] for i in board.get("items") or [] if i.get("kind") == "text"]
    earlier = _tagged(messages, "proposed")
    if earlier:                               # a follow-up (A-056): the proposal on screen comes back, adjusted
        steps = [dict(st, name="Night") if "name" in st else st for st in earlier["steps"]]
        return [P().tool_use("propose", {"summary": "The same, called Night.", "steps": steps})]
    if "rename" in asked and frames:          # A-055: the steps that change what is there
        return [P().tool_use("propose", {"summary": "Renames the frame.",
                                         "steps": [{"do": "rename", "item": frames[0], "name": "Later"}]})]
    if "rewrite" in asked and notes:
        return [P().tool_use("propose", {"summary": "Rewrites the note.", "steps": [
            {"do": "rewrite", "item": notes[0], "text": "Try this on Sunday"},
            {"do": "recolour", "items": notes[:1], "colour": "mint"}]})]
    if "untie" in asked and board.get("ties"):
        t = board["ties"][0]
        return [P().tool_use("propose", {"summary": "Undoes the tie.",
                                         "steps": [{"do": "remove", "ties": [{"from": t["from"], "to": t["to"]}]}]})]
    if "delete the frame" in asked and frames:
        return [P().tool_use("propose", {"summary": "Removes the frame and what is in it.",
                                         "steps": [{"do": "remove", "items": frames[:1]}]})]
    if "delete the note" in asked and notes:
        return [P().tool_use("propose", {"summary": "Removes the note.",
                                         "steps": [{"do": "remove", "items": notes[:1]}]})]
    if " tie " in said.split("<board>")[0] or "tie these" in said:      # "help me tie these two together"
        return [P().tool_use("propose", {"summary": "Ties the first two together.",
                                         "steps": [{"do": "tie", "from": refs[0], "to": refs[1], "label": "goes with"}]})]
    return [P().tool_use("propose", {"summary": "Frames the first two together.",
                                     "steps": [{"do": "frame", "name": "Together", "items": refs[:2]}]})]


def test_live(smart, monkeypatch):
    from mvp.channels.app import AppChannel
    from mvp.runtime import Runtime
    monkeypatch.setenv("MVP_APP_API", "1")
    monkeypatch.setenv("MVP_APP_HANDLE", H)
    # History (page 5): the estimated sessions of the made-up library, digests on request (A-042) under a quota of
    # three a day, and sessions the app measures (A-043).
    monkeypatch.setenv("MVP_DIGESTS", "1")
    monkeypatch.setenv("MVP_DIGESTS_A_DAY", os.environ.get("HARNESS_DIGESTS_A_DAY", "3"))
    monkeypatch.setenv("MVP_SESSIONS_LIVE", "1")
    monkeypatch.setenv("MVP_BOARD_AGENTS", "1")
    monkeypatch.setenv("MVP_APP_PICKERS", "1")    # as scripts/dev.sh: a task keeps the model picked for it
    monkeypatch.setenv("MVP_HISTORY_DELETE", "1")  # A-054, as scripts/dev.sh: live-delete.cjs, run last
    monkeypatch.setenv("MVP_BRAIN_SUGGEST", "1")  # A-058, off under scripts/dev.sh: live-offer.cjs
    monkeypatch.setenv("MVP_TASKS", "1")      # scheduled tasks can be made from the Rules page (A-045)
    monkeypatch.setenv("MVP_WEB_OFFER", "1")  # A-062, as scripts/dev.sh: live-web.cjs
    bot = smart["bot"]
    bot.brain_web_need = P().FakeProvider(Forever(web_need_step))
    bot.brain_board_route = P().FakeProvider(Forever(board_route_step))
    bot.brain_board_ask = P().FakeProvider(Forever(board_ask_step))
    bot.brain_board_change = P().FakeProvider(Forever(board_change_step))
    backend(smart)
    from mvp import sessions as SES
    from mvp import sessiondigest as SD
    import shutil
    person = bot.store.person(H)
    SES.build(person["library"], person.get("timezone") or "UTC")
    shutil.rmtree(SD.folder(person["library"]), ignore_errors=True)
    bot.brain_digest = P().FakeProvider(Forever(digest_step))
    secret = os.environ.get("HARNESS_DESKTOP_SECRET")
    if secret:
        # CHECK_DESKTOP=1 (search-loop A-063): the same fixtures behind the desktop channel, which answers a shell
        # that holds the secret and nothing else. The fixtures keep their own clock.
        from mvp.channels.desktop import DesktopChannel
        monkeypatch.setenv("MVP_APP_ORIGINS", "digest://app")
        Fixed = type("Fixed", (DesktopChannel,), {"clock": AppChannel.clock})
        ch = Fixed(secret, port=int(os.environ.get("HARNESS_PORT", "0")))
    else:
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
    smart["state"]["answers"]["mvp_interpret"] = interpret
    # A rule's preview (page 7): the made-up compose model recommends the first watercolor find.
    from mvp.tests.test_mvp import compose_picks
    smart["state"]["answers"]["mvp_compose"] = compose_picks({"n": 1, "title": "Watercolor portrait lesson 1",
                                                              "why": "It is the one you saved to try.", "verdict": "clear"})
    bot.brain_provider = P().FakeProvider(Forever(step))
    open(os.environ["HARNESS_PORT_FILE"], "w").write(str(ch.port))
    stopfile = os.environ["HARNESS_STOP_FILE"]
    while not os.path.exists(stopfile):
        time.sleep(0.5)
    stop.set(); t.join(timeout=5); ch.close()
