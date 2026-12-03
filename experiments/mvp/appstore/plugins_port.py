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
        if ident not in PLUGINS:
            raise Refused("There is no such plugin.", 404)
        return PLUGINS[ident]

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
        rec = {"id": ident, "name": p["name"], "kind": "social", "description": p["description"],
               "publisher": PUBLISHER, "verified": True, "included": True, "state": "installed",
               "categories": p["categories"],
               "authorization": "export"}       # mvp85 (app-branch P-B1): on the list too, as on the detail
        done = [r for r in self._imports(person["handle"], ident) if r["status"] == "done"]
        if done and done[-1].get("at"):
            rec["installedAt"] = done[-1]["at"]       # the first export of it that came in
        return rec

    def list(self, person):
        return [self.record(person, i) for i in PLUGINS]

    def catalog(self):
        return {"sections": [{"id": "sources", "title": "Your sources", "pluginIds": list(PLUGINS)}],
                "groups": [{"id": "media", "title": "Media"}],
                "categories": [{"id": "video", "label": "Video", "icon": "video", "group": "media"},
                               {"id": "social", "label": "Social media", "icon": "users", "group": "media"}],
                "featured": ["video", "social"]}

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
            raise Refused(NO["disable"])
        return self.record(person, ident)

    def refuse(self, ident, what):
        self._known(ident)
        raise Refused(NO[what])
