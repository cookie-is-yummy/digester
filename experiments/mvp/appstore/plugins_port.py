"""PROTOTYPE ONLY - mvp72 (step 6; A-038, Proposed): the two sources this server reads, as the app's Plugins page
defines a plugin (the app's own shapes: app/src/plugins/types.ts on the app's branch).

A source here is an export file the person sends: YouTube through Google Takeout, Instagram through its own
"download your information". There is no sign-in, nothing to install and no action to allow, so those requests are
answered with a plain reason. A plugin's page is built from the person's real imports: counts and dates only.
"""
import json

from .. import importjob as IJ
from .. import texts as T

PUBLISHER = "Scroll Digest"
PLUGINS = {
    "youtube": {
        "name": "YouTube", "categories": ["video"],
        "description": "Reads the watch history, likes and playlists in your Google Takeout export.",
        "tagline": "Reads your YouTube history from an export you send",
        "about": [{"type": "text", "text": "Ask Google Takeout for your YouTube data and send the file here. "
                                           "What you watched, liked and kept in playlists becomes searchable."},
                  {"type": "list", "items": [
                      {"lead": "Watch history", "text": "what you watched and when, as the export lists it."},
                      {"lead": "Likes and playlists", "text": "what you kept."},
                      {"lead": "Video details", "text": "each video's public details and length, from YouTube's "
                                                        "own service, kept 30 days."}]}],
        "access": ["Reads only the export file you send. It never signs in to your Google account.",
                   "Public video ids go to YouTube's service to get each video's details.",
                   "Titles and channel names go to the AI services you agreed to, to make your library "
                   "searchable."],
        "links": [{"label": "Google Takeout", "url": "https://takeout.google.com/"}],
        "how": "At Google Takeout, export \"YouTube and YouTube Music\" with history as JSON, then send the zip.",
    },
    "instagram": {
        "name": "Instagram", "categories": ["social"],
        "description": "Reads the saves, likes and collections in your Instagram export.",
        "tagline": "Reads what you saved and liked from an export you send",
        "about": [{"type": "text", "text": "Ask Instagram for a copy of your information as JSON and send the file "
                                           "here. What you saved, liked and sent to yourself becomes searchable."},
                  {"type": "list", "items": [
                      {"lead": "Saves, likes and collections", "text": "what you kept, with its caption."},
                      {"lead": "Messages", "text": "never read. Only the posts shared in them are counted."},
                      {"lead": "Friends' posts", "text": "counted, never shown or sent to an AI service."}]}],
        "access": ["Reads only the export file you send. It never signs in to your Instagram account.",
                   "No Instagram photo or video is fetched.",
                   "Captions of public posts go to the AI services you agreed to, to make your library "
                   "searchable."],
        "links": [{"label": "Instagram: download your information", "url": T.IG_SCHEDULE_LINK.partition("?")[0]}],
        "how": "In Instagram's Accounts Center, download your information as JSON, then send the zip.",
    },
}
# mvp91 (A-047, app-branch P-B6): the three integrations that come with the app and need no sign-in, each with the
# actions this server really runs, under the agreed ids. `runs`: the server's own action name (the map lives here).
ASKED = "It runs when you ask for it in a chat, or in a rule you started. A scheduled task asks first."
INTEGRATIONS = {
    "email": {
        "name": "Email", "categories": ["email"],
        "description": "Sends an answer to your own address, and opens drafts in your mail app.",
        "tagline": "Sends answers to your own confirmed address",
        "about": [{"type": "text", "text": "An answer can be emailed to you: to your own address, once you have "
                                           "confirmed it. A draft to someone else opens in your own mail app, and "
                                           "you send it yourself."}],
        "access": ["We only ever send to your own confirmed address.",
                   "A draft to someone else is a link that opens your mail app. We never send to anyone else."],
        "groups": [{"id": "send", "title": "Send", "actions": [
            {"id": "email.send", "runs": "email.send", "label": "Email an answer to you",
             "description": "The same answer as in the chat, to your own confirmed address. " + ASKED},
            {"id": "email.open_draft", "runs": "email.draft_link", "label": "Open a draft in your mail app",
             "description": "A link that opens one draft, to someone else, in your own mail app. You send it."}]}],
    },
    "calendar_link": {
        "name": "Calendar link", "categories": ["calendar"],
        "description": "Offers an \"add to calendar\" link and file for any calendar.",
        "tagline": "A link and a file for any calendar, with no sign-in",
        "about": [{"type": "text", "text": "When an answer has a date, it can come with a link and a calendar file. "
                                           "Nothing is written to a calendar: you add it yourself."}],
        "access": ["It signs in to no calendar and reads none.", "The link and the file hold the answer's own "
                                                                  "title, date and link."],
        "groups": [{"id": "offer", "title": "Offer", "actions": [
            {"id": "calendar_link.offer_event", "runs": "calendar.add", "label": "Offer a calendar entry",
             "description": "An \"add to calendar\" link in the answer and a file on its email. " + ASKED}]}],
    },
    "todo": {
        "name": "To-do list", "categories": ["tasks"],
        "description": "Keeps a to-do list of your own from the things an answer picked.",
        "tagline": "Your own list, kept here",
        "about": [{"type": "text", "text": "A pick of an answer can go on a list of your own. The list is kept by "
                                           "this app, not in another service."}],
        "access": ["The list is kept with your library and is deleted with your data.",
                   "Nothing is sent to another service."],
        "groups": [{"id": "add", "title": "Add", "actions": [
            {"id": "todo.add_item", "runs": "todo.add", "label": "Add to your list",
             "description": "Each pick of the answer goes on your own to-do list. " + ASKED}]}],
    },
}
NO_INTEGRATION = {
    "uninstall": "It comes with the app, so it cannot be removed.",
    "disable": "Turning it off is not built on this server yet. It only runs when you ask for it.",
    "connect": "It has no sign-in.",
    "disconnect": "There is no sign-in to end.",
    "permissions": "Each action's permission is fixed on this server for now.",
}
NO = {"uninstall": "It comes with the app, so it cannot be removed. Deleting your data removes what it brought in.",
      "disable": "Turning a source off is not built on this server yet.",
      "connect": "This source has no sign-in: it reads an export file you send.",
      "disconnect": "There is no sign-in to end. Deleting your data removes what it brought in.",
      "permissions": "A source is only read from: it has no actions to allow.",
      "events": "This server does not send plugin events."}


class Refused(Exception):
    def __init__(self, reason, status=422):
        super().__init__(reason)
        self.reason, self.status = reason, status


def _day(iso):
    from datetime import datetime
    try:
        d = datetime.fromisoformat(str(iso).replace("Z", "+00:00"))
    except ValueError:
        return None
    return f"{d.day} {d.strftime('%b %Y')}"


class Plugins:
    def __init__(self, bot):
        self.bot = bot

    def _known(self, ident):
        if ident in INTEGRATIONS:
            return INTEGRATIONS[ident]
        if ident not in PLUGINS:
            raise Refused("There is no such plugin.", 404)
        return PLUGINS[ident]

    # ---------- mvp91: the integrations that come with the app ----------
    def _integration(self, ident):
        p = INTEGRATIONS[ident]
        return {"id": ident, "name": p["name"], "kind": "integration", "description": p["description"],
                "publisher": PUBLISHER, "verified": True, "included": True, "state": "installed",
                "categories": p["categories"], "authorization": "none"}

    def _groups(self, ident):
        """Its actions as the registry has them today: one that is gone from the registry is not listed."""
        from ..actions import REGISTRY
        out = []
        for g in INTEGRATIONS[ident]["groups"]:
            acts = [{"id": a["id"], "label": a["label"], "description": a["description"], "permission": "allow"}
                    for a in g["actions"] if a["runs"] in REGISTRY and REGISTRY[a["runs"]].who == "anyone"]
            if acts:
                out.append({"id": g["id"], "title": g["title"], "actions": acts})
        return out

    def _integration_detail(self, person, ident):
        p = INTEGRATIONS[ident]
        steps, status = [], "connected"
        details = [{"label": "Signs in with", "value": "Nothing: it comes with the app"}]
        if ident == "email":
            ok = self.bot.store.email_of(person["handle"])[1]
            status = "connected" if ok else "not_connected"
            details.append({"label": "Your address", "value": "Confirmed" if ok else "Not confirmed yet"})
            steps.append({"id": "address", "title": "Your own address", "status": "done" if ok else "pending",
                          "text": "Answers can be emailed to you." if ok else
                          "No address of yours is confirmed yet, so nothing can be emailed."})
        return {"id": ident, "tagline": p["tagline"], "about": p["about"], "access": p["access"],
                "authorization": "none", "links": [],
                "connection": {"status": status, "details": details, "steps": steps},
                "actionGroups": self._groups(ident)}

    def _imports(self, h, ident):
        """This person's imports that carried this source, newest first."""
        out = []
        for r in self.bot.store.imports_of(h, 50):
            try:
                n = int((json.loads(r.get("sources") or "{}")).get(ident) or 0)
            except (ValueError, TypeError):
                n = 0
            if n:
                out.append(r)
        return out

    def record(self, person, ident):
        p = self._known(ident)
        if ident in INTEGRATIONS:
            return self._integration(ident)
        rec = {"id": ident, "name": p["name"], "kind": "social", "description": p["description"],
               "publisher": PUBLISHER, "verified": True, "included": True, "state": "installed",
               "categories": p["categories"],
               "authorization": "export"}       # mvp85 (app-branch P-B1): on the list too, as on the detail
        done = [r for r in self._imports(person["handle"], ident) if r["status"] == "done"]
        if done and done[-1].get("at"):
            rec["installedAt"] = done[-1]["at"]       # the first export of it that came in
        return rec

    def list(self, person):
        return [self.record(person, i) for i in list(PLUGINS) + list(INTEGRATIONS)]

    def catalog(self):
        return {"sections": [{"id": "sources", "title": "Your sources", "pluginIds": list(PLUGINS)},
                             {"id": "included", "title": "Comes with the app", "pluginIds": list(INTEGRATIONS)}],
                "groups": [{"id": "media", "title": "Media"}, {"id": "tools", "title": "Tools"}],
                "categories": [{"id": "video", "label": "Video", "icon": "video", "group": "media"},
                               {"id": "social", "label": "Social media", "icon": "users", "group": "media"},
                               {"id": "email", "label": "Email", "icon": "mail", "group": "tools"},
                               {"id": "calendar", "label": "Calendar & events", "icon": "calendar", "group": "tools"},
                               {"id": "tasks", "label": "Tasks", "icon": "check", "group": "tools"}],
                "featured": ["video", "social", "email", "calendar", "tasks"]}

    def connection(self, person, ident):
        p = self._known(ident)
        h = person["handle"]
        try:
            view = self.bot.view(person["library"])
            n = sum(1 for it in view.items.values() if it.platform == ident)
        except Exception:  # noqa: BLE001 - a library that does not load reads as nothing brought in
            n = 0
        rows = self._imports(h, ident)
        done = next((r for r in rows if r["status"] == "done"), None)
        last = rows[0] if rows else None
        if self.history(person, ident) is False:
            # mvp90 (app-branch P-B7): set aside, not gone. No count is read: the view leaves its items out.
            return {"status": "connected", "details": [{"label": "Comes in by", "value": "An export file you send"},
                                                       {"label": "History", "value": "Off. Nothing was deleted."}],
                    "steps": [{"id": "export", "title": "Your export", "chips": ["Read only"], "status": "done",
                               "text": "Its history is off: search, answers, digests and rules leave it out. "
                                       "Nothing was deleted."}]}
        step = {"id": "export", "title": "Your export", "chips": ["Read only"],
                "action": {"kind": "import", "label": "Send a new export" if n else "Send your export"}}
        details = [{"label": "Comes in by", "value": "An export file you send"}]
        note = None
        if n:
            when = _day(done["at"]) if done else None
            step.update(status="done", text=f"{n:,} items in your library" + (f"; last brought in on {when}."
                                                                             if when else "."))
            details.append({"label": "Items", "value": f"{n:,}"})
            if when:
                details.append({"label": "Last import", "value": when})
        else:
            step.update(status="pending", text=p["how"])
        steps = [step]
        status = "connected" if n else "not_connected"
        if last is not None and last["status"] == "running":
            now = next((s for s in IJ.view(self.bot.store, h, 1)[0]["stages"] if s["status"] == "running"), None)
            steps.append({"id": "import", "status": "pending", "title": "Reading your export",
                          "text": (now["label"] + "." if now else "It has started.")})
        elif last is not None and last["status"] != "done" and (done is None or last["id"] > done["id"]):
            from ..refresh import IJ_WHY
            note = "The last export sent was not brought in: " + \
                   IJ_WHY.get(last["status"], "the import did not finish") + "."
            steps.append({"id": "import", "status": "warning", "title": "The last export was not brought in",
                          "text": note, "action": {"kind": "import", "label": "Send it again"}})
            if n:
                status = "attention"
        out = {"status": status, "details": details, "steps": steps}
        if note and status == "attention":
            out["note"] = note
        return out

    def detail(self, person, ident):
        p = self._known(ident)
        if ident in INTEGRATIONS:
            return self._integration_detail(person, ident)
        return {"id": ident, "tagline": p["tagline"], "about": p["about"], "access": p["access"],
                "authorization": "export", "links": p["links"], "connection": self.connection(person, ident),
                "actionGroups": [], **({} if self.history(person, ident) is None
                                       else {"history": {"enabled": self.history(person, ident)}})}

    def history(self, person, ident):
        """True: its history is read. False: switched off. None: nothing of it was ever brought in (no switch)."""
        if ident in self.bot.history_off(person["handle"]):
            return False
        return True if any(r["status"] == "done" for r in self._imports(person["handle"], ident)) else None

    def set_history(self, person, ident, body):
        """PATCH /plugins/{id}/history {enabled}: off sets aside what its exports brought in, for every reader of
        the library, and deletes nothing; on brings it back. -> the detail."""
        self._known(ident)
        if not isinstance(body, dict) or not isinstance(body.get("enabled"), bool):
            raise Refused("Say whether it is on: {\"enabled\": true}.", 400)
        if ident in INTEGRATIONS:
            raise Refused("It brings in no history.", 422)
        if self.history(person, ident) is None:
            raise Refused("Nothing of this source has been brought in yet.", 409)
        self.bot.set_history(person["handle"], ident, body["enabled"])
        return self.detail(person, ident)

    def install(self, person, ident):
        return self.record(person, ident)                 # it comes with the app: already there

    def enable(self, person, ident, body):
        self._known(ident)
        if not isinstance(body, dict) or not isinstance(body.get("enabled"), bool):
            raise Refused("Say whether it is on: {\"enabled\": true}.", 400)
        if not body["enabled"]:
            raise Refused((NO_INTEGRATION if ident in INTEGRATIONS else NO)["disable"])
        return self.record(person, ident)

    def refuse(self, ident, what):
        self._known(ident)
        raise Refused((NO_INTEGRATION if ident in INTEGRATIONS else NO)[what])
