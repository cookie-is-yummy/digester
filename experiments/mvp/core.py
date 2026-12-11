"""PROTOTYPE ONLY - the bot: message handler, executor and scheduler (docs/06 'Executor', BRIEF-10 sections 4 and 5).

Only this bot sends (AGENTS.md rule 5): retrieve and compose read; the interpreter fills forms (rule 6).
Bot is assembled from mixins: handler.py (messages in), onboarding.py (the setup after consent), todos.py (to-dos and library counts), outputs.py (a spec's
`do`, acting on an answer, the person's email), executor.py (one run with its outside block, and the send) and
scheduler.py (timed sends, and the inbox check of refresh.py). What it says is in texts.py. The names below stay
importable from mvp.core.
"""
import json
import os
import sys
import threading
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from . import config
from .attention import AttentionMixin
from .browser import BrowserMixin   # round 10, slice V
from .cancel import CancelMixin   # round 9, slice B
from .digest import DigestMixin
from .drafts import DraftsMixin   # round 9, slice A
from .executor import ExecutorMixin
from .followup import FollowupMixin
from .handler import (
    ENDS_PENDING,
    MAX_MESSAGES_PER_HOUR,
    MAX_MESSAGES_PER_MINUTE,
    PENDING_TTL,
    HandlerMixin,
    norm_handle,
)
from .libview import LibraryView
from .offers import OffersMixin   # round 9, slice C
from .onboarding import OnboardingMixin
from .outputs import OutputsMixin
from .postacts import PostactsMixin   # round 9, slice C
from .receipts import ReceiptsMixin   # round 9, W9
from .scheduler import (
    MAX_RETRIES,
    MISSED_AFTER,
    RETRY_AFTER,
    UNANSWERED_CHECK,
    UNANSWERED_PAUSE,
    SchedulerMixin,
)
from .store import Store
from .todos import TodoMixin
from .texts import (
    AGREE,
    CONSENT,
    CONSENT_VERSION,
    HELP,
    LAST_SEND,
    LIMIT,
    LIMIT_TOTAL,
    LOADING,
    NEGATION,
    NO,
    NOTHING_PENDING,
    PAUSED_QUIET,
    QUICK_FEEDBACK,
    REACTION_TEXT,
    SCHEDULED_FOOTER,
    STILL_USEFUL,
    UNKNOWN,
    YES,
)

__all__ = [
    "AGREE",
    "CONSENT",
    "CONSENT_VERSION",
    "ENDS_PENDING",
    "HELP",
    "LAST_SEND",
    "LIMIT",
    "LIMIT_TOTAL",
    "LOADING",
    "MAX_MESSAGES_PER_HOUR",
    "MAX_MESSAGES_PER_MINUTE",
    "MAX_RETRIES",
    "MISSED_AFTER",
    "NEGATION",
    "NO",
    "NOTHING_PENDING",
    "PAUSED_QUIET",
    "PENDING_TTL",
    "QUICK_FEEDBACK",
    "REACTION_TEXT",
    "RETRY_AFTER",
    "SCHEDULED_FOOTER",
    "STILL_USEFUL",
    "UNANSWERED_CHECK",
    "UNANSWERED_PAUSE",
    "UNKNOWN",
    "YES",
    "Bot",
    "norm_handle",
]


class Bot(HandlerMixin, FollowupMixin, OnboardingMixin, TodoMixin, OutputsMixin, ExecutorMixin, SchedulerMixin,
          AttentionMixin, DigestMixin,   # round 8: trends and the theme check (attention.py), the recap (digest.py)
          DraftsMixin,   # round 9, slice A: emails to other people (drafts.py)
          CancelMixin,   # round 9, slice B: the cancel helper (cancel.py)
          OffersMixin, PostactsMixin,   # round 9, slice C: numbered offers (offers.py), acting on a post (postacts.py)
          ReceiptsMixin,   # round 9, W9: "what did you do for me" (receipts.py)
          BrowserMixin):   # round 10, slice V: the browser that cancels for the person (browser.py; A-016, Proposed)
    def __init__(self, channel, store=None, pool=None, clock=None):
        self.channel = channel
        self.store = store or Store(config.DB)
        if pool is None:
            from .engines import EnginePool
            pool = EnginePool()
        self.pool = pool
        self.clock = clock or (lambda: datetime.now(timezone.utc))
        self.views = {}
        self._views_lock = threading.Lock()
        self._locks = {}      # handle -> lock: one person's messages and timed sends never run at the same time
        self._tl = threading.local()   # what happened to the message this thread is handling (for the journal)
        self._arrivals = {}   # handle -> real times of recent messages
        self.max_per_minute = MAX_MESSAGES_PER_MINUTE   # None switches the flood guard off (batch test runs)
        self._refresher = None

    @property
    def refresher(self):
        """The inbox watcher and importer (refresh.py), made on first use."""
        if self._refresher is None:
            from .refresh import Refresher
            self._refresher = Refresher(self)
        return self._refresher

    @refresher.setter
    def refresher(self, value):
        self._refresher = value

    # ---------- people ----------
    def load_people(self, path=None):
        path = self.people_path = path or getattr(self, "people_path", None) or config.PEOPLE
        if not os.path.exists(path):
            return 0
        with open(path, encoding="utf-8") as f:
            people = json.load(f)
        # a person who asked for deletion is not added back from people.json (this store's own list: PRIV-3)
        deleted = self.store.deleted_handles()
        n = 0
        for i, (handle, p) in enumerate(people.items(), 1):
            handle = norm_handle(handle)
            if handle in deleted:
                print(f"people.json, person {i}: skipped, they asked for their data to be deleted", file=sys.stderr)
                continue
            n += 1
            lib = p.get("library")
            if not lib:      # mvp99: a person named with no library yet (a demo, a new founder) starts on an empty one
                from .signup_web import ensure_empty_library
                lib = os.path.join(config.HOME, "libraries", f"{handle.lstrip('+@')}-empty")
                ensure_empty_library(lib)
            if not os.path.isabs(lib):  # "data/all" means the repo's data folder, wherever the bot is started from
                lib = next((os.path.join(b, lib) for b in (config.REPO, os.getcwd(), os.path.dirname(os.path.abspath(path)))
                            if os.path.isdir(os.path.join(b, lib))), lib)
            lib = os.path.abspath(lib)
            if not os.path.isfile(os.path.join(lib, "corpus", "items.jsonl")):
                raise SystemExit(f"people.json, person {i}: there is no library at {lib}")
            try:
                ZoneInfo(p.get("timezone", "America/New_York"))
            except Exception:  # noqa: BLE001
                raise SystemExit(f"people.json, person {i}: unknown timezone {p.get('timezone')!r}") from None
            self.store.upsert_person(handle, p.get("name"), lib, p.get("timezone", "America/New_York"))
        self.assume_consent()
        return n

    def assume_consent(self):
        """mvp101 (A-053): with MVP_CONSENT_ASSUMED=1 every listed person who has not agreed is stored as agreed,
        under a version that ends in "+assumed" (and names Anthropic, as onboarding's text will). Without the
        switch every such agreement is cleared, so the consent text is asked for again. A real agreement is never
        changed. With the switch, a setup question still open is closed too. -> how many things changed."""
        from . import texts as T
        n = 0
        for p in self.store.q("SELECT handle, consent_version FROM people"):
            v = p["consent_version"]
            if config.consent_assumed() and not v:
                self.store.set_consent(p["handle"], T.CONSENT_VERSION + "+anthropic" + config.ASSUMED)
                n += 1
            elif not config.consent_assumed() and v and str(v).endswith(config.ASSUMED):
                self.store.x("UPDATE people SET consent_version=NULL, consent_at=NULL WHERE handle=?", (p["handle"],))
                n += 1
            if config.consent_assumed():
                # a setup question left open from an agreement typed earlier would hold the chat core back ("open"):
                # with the switch on the questions are onboarding's, so it ends quietly, as an unanswered one does
                st = self.store.get_state(f"onboard:{p['handle']}")
                if isinstance(st, dict) and st.get("step") not in (None, "done"):
                    self._set_onboard(p["handle"], "done", self.clock())
                    n += 1
        return n

    def view(self, library):
        with self._views_lock:
            # read each time, never kept: an import gives the person a new library, and the switch follows them
            off = self._read_history_off(library)
            key = (os.path.abspath(library), off) if off else library
            if key not in self.views:
                self.views[key] = LibraryView(library, off) if off else LibraryView(library)
            return self.views[key]

    # ---------- mvp90 (app-branch P-B7): a source's history, switched off and on again ----------
    def _read_history_off(self, library):
        off = set()
        try:
            want = os.path.abspath(library)       # a caller may hand the folder as kept, or as a whole path
            for r in self.store.q("SELECT handle, library FROM people WHERE library IS NOT NULL"):
                if r["library"] and os.path.abspath(r["library"]) == want:
                    off |= set(self.store.get_state(f"history_off:{r['handle']}") or [])
        except Exception as e:  # noqa: BLE001 - a store that cannot be read switches nothing off or on
            print(f"history switch: {type(e).__name__}", file=__import__("sys").stderr)
        return frozenset(off)

    def history_off(self, handle):
        """The platforms whose history this person switched off."""
        return sorted(set(self.store.get_state(f"history_off:{handle}") or []))

    def set_history(self, handle, platform, enabled):
        """Their history from one platform is set aside (off) or back (on). Nothing is deleted: the view is made
        again without it, and every reader of the view follows."""
        off = set(self.store.get_state(f"history_off:{handle}") or [])
        off = (off - {platform}) if enabled else (off | {platform})
        self.store.set_state(f"history_off:{handle}", sorted(off))

    def lock_for(self, handle):
        with self._views_lock:
            return self._locks.setdefault(handle, threading.RLock())

    def note(self, **kw):
        """Facts about the message being handled (intent, run, reply), for the inbound journal. No text."""
        trace = getattr(self._tl, "trace", None)
        if trace is not None:
            trace.update(kw)
