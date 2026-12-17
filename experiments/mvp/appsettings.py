"""PROTOTYPE ONLY - mvp82 (app-branch C-B2, C-B10, C-B11, C-B12, H-B6; A-043's third answer): the app's settings.

One record of state a person (`appsettings:<handle>`, removed with their data) holds the switches that had no
home; the rest is read from where it already lives:

  web consent      brain/outsideweb.ALLOW_STATE (a yes covers YouTube and the open web, as a typed yes does today)
  privacy level    brainwire.privacy_of / set_privacy (A-025)
  taste            here: off means no line is written and no search or answer reads the record (A-026)
  linksOnly        here: a chat turn of the app answers with links only (A-024)
  listPrivate      here: a session and a Tracker day list the person's own private items, marked (H-B6)
  removeWithScroll here: removing a scroll session from the workspace also removes its history session (A-043)

Nothing here asks a model. Usage is read from the cost ledger: figures only.
"""
from datetime import datetime, timedelta

KEY = "appsettings:{h}"
DEFAULTS = {"taste": True, "linksOnly": False, "listPrivate": False, "removeWithScroll": False}
USAGE_DAYS = 30


class Refused(Exception):
    def __init__(self, reason, status=400):
        super().__init__(reason)
        self.reason, self.status = reason, status


def load(store, h):
    got = store.get_state(KEY.format(h=h))
    got = got if isinstance(got, dict) else {}
    return {k: (got[k] if isinstance(got.get(k), bool) else v) for k, v in DEFAULTS.items()}


def get(store, h, name):
    return load(store, h)[name]


def view(bot, person):
    from . import brainwire as BW
    from .brain import outsideweb as OW
    from .brain import taste as TS
    from .brain import websearch as WS
    h = person["handle"]
    own = load(bot.store, h)
    pv = BW.privacy_of(bot, h)
    return {
        # `open`: their yes names the open web (a yes under the older YouTube line does not): the chat's card reads it
        "web": {"consent": bool(OW.allowed(bot.store, h)), "available": bool(WS.on()),
                "open": bool(WS.allowed(bot.store, h))},
        "privacy": {"topics": pv["topics"], "names": pv["names"], "allTopics": list(BW.PRIVACY_TOPICS)},
        "taste": {"on": own["taste"], "available": bool(TS.on())},
        "linksOnly": own["linksOnly"],
        "history": {"listPrivate": own["listPrivate"], "removeWithScroll": own["removeWithScroll"]},
        "models": models(),
    }


def models():
    """C-B2: what the pickers may offer, so the app shows only what this server runs."""
    from . import brainwire as BW
    return {"on": BW.pickers_on(), "models": list(BW.PICK_MODELS), "efforts": list(BW.PICK_EFFORTS),
            "maxEffort": dict(BW.PICK_MAX_EFFORT)}   # mvp102: a model's top effort; a higher pick is lowered


def _bool(v, name):
    if not isinstance(v, bool):
        raise Refused(f"`{name}` is true or false.")
    return v


def patch(bot, person, body):
    """Only what the body names changes. Everything is checked before anything is written. -> the view after."""
    from . import brainwire as BW
    from .brain import outsideweb as OW
    if not isinstance(body, dict):
        raise Refused("Send the settings to change as an object.")
    unknown = set(body) - {"web", "privacy", "taste", "linksOnly", "history"}
    if unknown:
        raise Refused("That is not a setting: " + ", ".join(sorted(str(k)[:40] for k in unknown)) + ".")
    h, store = person["handle"], bot.store
    own, todo = load(store, h), []
    if "web" in body:
        w = body["web"]
        if not isinstance(w, dict) or set(w) != {"consent"}:
            raise Refused("`web` takes `consent` only.")
        yes = _bool(w["consent"], "web.consent")
        key = OW.ALLOW_STATE.format(h=h)
        # their yes in the app names the open web, as the app's own line does; a no ends both
        todo.append(lambda: store.set_state(key, dict(store.get_state(key) or {}, on=yes, open_web=yes)))
    if "privacy" in body:
        p = body["privacy"]
        if not isinstance(p, dict) or not isinstance(p.get("topics"), list) or not isinstance(p.get("names"), list) \
                or set(p) - {"topics", "names", "allTopics"}:
            raise Refused("`privacy` takes `topics` and `names`, each a list.")
        bad = [t for t in p["topics"] if t not in BW.PRIVACY_TOPICS]
        if bad or not all(isinstance(n, str) for n in p["names"]):
            raise Refused("`privacy.topics` holds topics of the list only, and `privacy.names` plain names.")
        todo.append(lambda: BW.set_privacy(bot, h, p["topics"], p["names"]))
    if "taste" in body:
        t = body["taste"]
        if not isinstance(t, dict) or set(t) - {"on", "clear"} or not t:
            raise Refused("`taste` takes `on`, and `clear` to remove the record.")
        if "on" in t:
            own["taste"] = _bool(t["on"], "taste.on")
        if "clear" in t and _bool(t["clear"], "taste.clear"):
            todo.append(lambda: BW.taste_clear(bot, h))
    if "linksOnly" in body:
        own["linksOnly"] = _bool(body["linksOnly"], "linksOnly")
    if "history" in body:
        hs = body["history"]
        if not isinstance(hs, dict) or set(hs) - {"listPrivate", "removeWithScroll"} or not hs:
            raise Refused("`history` takes `listPrivate` and `removeWithScroll`.")
        for k in hs:
            own[k] = _bool(hs[k], "history." + k)
    for run in todo:
        run()
    store.set_state(KEY.format(h=h), own)
    return view(bot, person)


def usage(bot, person, days=USAGE_DAYS):
    """C-B12: what this person's use cost today, the cap, and the spend of each of the last days. Figures only."""
    from . import config, llm
    ai = llm.ai
    h, lib = person["handle"], person.get("library")
    refs = {h, llm.person_ref(h)}
    by_day = {}
    for r in llm._rows(ai.LEDGER):
        if r.get("person") in refs and r.get("purpose") not in llm.BUILD_PURPOSES:
            d = str(r.get("at", ""))[:10]
            by_day[d] = by_day.get(d, 0.0) + float(r.get("cost_usd") or 0)
    for r in (llm._lib_rows(lib) if lib else []):
        d = str(r.get("at", ""))[:10]
        by_day[d] = by_day.get(d, 0.0) + float(r.get("cost_usd") or 0)
    today = datetime.now()
    out = []
    for k in range(days - 1, -1, -1):
        d = (today - timedelta(days=k)).strftime("%Y-%m-%d")
        out.append({"day": d, "usd": round(by_day.get(d, 0.0), 4)})
    spent = round(llm.spent_today(h, lib), 4) if lib else out[-1]["usd"]
    cap = config.daily_cap()
    return {"today": {"usd": spent, "capUsd": cap, "leftUsd": round(max(0.0, cap - spent), 4),
                      "reached": bool(bot._over_cap(person)) if hasattr(bot, "_over_cap") else spent >= cap},
            "days": out, "currency": "USD"}
