"""PROTOTYPE ONLY - mvp95 (app-branch H-B5 and H-B9, first slice): accounts the person says are their own.

docs/05-processor.md: the processor suggests an own account and the person confirms it. Here nothing is suggested:
an import never opens the export's messages, so there is no thread to judge. The person names an Instagram account;
it is kept as confirmed, in the contract's OwnAccount shape as far as this store goes.

What a confirmed account changes, at the next import and not before: its posts are no longer taken for a friend's
(a mutual follow), so they stay in the library like any other post. Nothing is read, built or paid for here.

State (removed with the person's data, as every `…:{handle}` key is):
  own_accounts:{handle}   [{id, platform, handle, status: "confirmed", confirmedAt}]
  own_applied:{handle}    the handles the library in use was built with"""
from __future__ import annotations

import re
import secrets
from datetime import datetime, timezone

MOST = 5                                   # accounts a person may name: their own, not a list of friends
HANDLE = re.compile(r"^[a-z0-9._]{1,30}$")
PLATFORMS = ("instagram",)
NOTE = "It counts from your next import. Bring in an Instagram export to apply it."
NOTE_OFF = "Its posts count as a friend's again from your next import."


class Refused(Exception):
    def __init__(self, reason, status=422):
        super().__init__(reason)
        self.reason, self.status = reason, status


def rows(store, handle):
    got = store.get_state(f"own_accounts:{handle}", None)
    return [r for r in got if isinstance(r, dict) and r.get("handle")] if isinstance(got, list) else []


def handles(store, handle, platform="instagram"):
    """The confirmed handles of one platform, for the import."""
    return sorted({r["handle"] for r in rows(store, handle)
                   if r.get("platform") == platform and r.get("status") == "confirmed"})


def applied(store, handle):
    got = store.get_state(f"own_applied:{handle}", None)
    return {str(x) for x in got} if isinstance(got, list) else set()


def mark_applied(store, handle, used):
    """The import that just became the library in use was built with these."""
    store.set_state(f"own_applied:{handle}", sorted(used))


def clean(value):
    h = str(value or "").strip().lower()
    for lead in ("https://www.instagram.com/", "https://instagram.com/", "instagram.com/", "@"):
        if h.startswith(lead):
            h = h[len(lead):]
    h = h.strip("/")
    if not HANDLE.match(h):
        raise Refused("That is not an Instagram username: letters, numbers, dots and underscores.", 400)
    return h


def _counts(view, handle):
    """How many things of the library in use are by this account. Counts only."""
    n = 0
    for it in getattr(view, "items", {}).values():
        if getattr(it, "platform", None) == "instagram" and (it.creator or "").lstrip("@").lower() == handle:
            n += 1
    return n


def listing(bot, person):
    """GET /app/history/own-accounts -> {accounts, most, note}."""
    h = person["handle"]
    done = applied(bot.store, h)
    try:
        view = bot.view(person["library"])
    except Exception:  # noqa: BLE001 - no library yet: the list still reads
        view = None
    out = []
    for r in rows(bot.store, h):
        is_on = r["handle"] in done
        one = {"id": r["id"], "platform": r["platform"], "handle": r["handle"], "status": r["status"],
               "confirmedAt": r.get("confirmedAt"), "applied": is_on,
               "counts": {"posts": _counts(view, r["handle"]) if is_on and view is not None else 0}}
        if not is_on:
            one["note"] = NOTE
        out.append(one)
    gone = sorted(done - {r["handle"] for r in rows(bot.store, h)})
    body = {"accounts": out, "most": MOST}
    if gone:
        body["note"] = NOTE_OFF
    return body


def _changed(store, handle):
    # the same export may be brought in again: it now reads differently (refresh.py's review fix X2 would refuse it)
    store.del_state(f"importhash:{handle}")


def add(bot, person, body):
    """POST /app/history/own-accounts {platform?, handle} -> the listing."""
    if not isinstance(body, dict) or set(body) - {"platform", "handle"}:
        raise Refused("Send {\"handle\": \"…\"}.", 400)
    platform = body.get("platform") or "instagram"
    if platform not in PLATFORMS:
        raise Refused("Only an Instagram account can be named for now.")
    name = clean(body.get("handle"))
    h = person["handle"]
    have = rows(bot.store, h)
    if any(r["handle"] == name and r["platform"] == platform for r in have):
        return listing(bot, person)
    if len(have) >= MOST:
        raise Refused(f"You can name {MOST} accounts of your own. Remove one first.", 409)
    have.append({"id": "oac_" + secrets.token_hex(8), "platform": platform, "handle": name, "status": "confirmed",
                 "confirmedAt": datetime.now(timezone.utc).isoformat()})
    bot.store.set_state(f"own_accounts:{h}", have)
    _changed(bot.store, h)
    return listing(bot, person)


def remove(bot, person, ident):
    """DELETE /app/history/own-accounts/{id} (or PUT {status: "rejected"}) -> the listing."""
    h = person["handle"]
    have = rows(bot.store, h)
    left = [r for r in have if r.get("id") != ident]
    if len(left) == len(have):
        raise Refused("There is no such account.", 404)
    bot.store.set_state(f"own_accounts:{h}", left)
    _changed(bot.store, h)
    return listing(bot, person)


def put(bot, person, ident, body):
    """PUT /app/history/own-accounts/{id} {status}: nothing here is only suggested, so `confirmed` changes nothing."""
    if not isinstance(body, dict) or body.get("status") not in ("confirmed", "rejected") or set(body) != {"status"}:
        raise Refused("Send {\"status\": \"confirmed\"} or {\"status\": \"rejected\"}.", 400)
    if body["status"] == "rejected":
        return remove(bot, person, ident)
    if not any(r.get("id") == ident for r in rows(bot.store, person["handle"])):
        raise Refused("There is no such account.", 404)
    return listing(bot, person)
