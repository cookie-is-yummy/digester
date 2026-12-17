"""PROTOTYPE ONLY - the backend as a desktop shell starts it (mvp115; A-063).

    <python> -m mvp.desktop --profile <folder> [--origin digest://app] [--timezone Europe/Berlin]
    <python> /path/to/experiments/mvp/desktop.py --profile <folder>      the same, from any working directory

Not for a terminal: a shell (Electron's main process, or the stand-in in app/e2e/desktop/shell.cjs) starts it as a
child and talks to it over the child's own pipes.

  stdin    first line: {"secret": "<at least 32 characters>", "keys": {"OPENAI_API_KEY": "...", ...}}. The secret
           is made by the shell for this one start; the keys are the person's own, as the shell keeps them (may
           be absent). Neither is ever in the arguments, a URL or a log, and no *_API_KEY of the shell's own
           environment is used. After that the pipe only has to stay open: when it
           closes (the shell quit or crashed), or says {"cmd": "quit"}, this process stops its listener, its
           scheduler and its search engines, and exits.
  stdout   one JSON object a line, and nothing else (every other print of the backend goes to stderr):
             {"event": "listening", "protocol": 1, "port": <the port the system gave>, "build": "..."}
             {"event": "ready"}                        the libraries are read; searches answer from now on
             {"event": "error", "code": "...", "message": "..."}      and the process exits with 3
             {"event": "stopped"}
  stderr   the backend's own lines, as in a terminal. No secret, and no text of a message or an answer.

One profile folder holds everything it writes. Each location is fixed before any module of the backend is imported,
so nothing falls back to the checkout's data/ folder or to another person's library:

  <profile>/profile.json       that this profile was started once, and the name of its one person
  <profile>/state/             MVP_HOME: people.json, mvp.sqlite, the app's own records, libraries/
  <profile>/inbox/             MVP_INBOX: copies of the files being imported
  <profile>/derived/           MVP_DERIVED_HOME: what can be built again
  <profile>/accounting/        MVP_LEDGER_HOME: what the models cost, so a restart does not reset a cap

A folder that does not exist, or is empty, is a first run. A profile that was started before and has lost its
database is not: it is refused ("profile_damaged") and never replaced with a blank one.

What is on is the short list in SWITCHES, not the founders' scripts/dev.sh: every other MVP_* name in the
shell's environment is dropped. Consent is never assumed here.
"""
import argparse
import json
import os
import sys
import threading

if __name__ == "__main__" and not __package__:       # run by its path: make `mvp` importable, wherever it is run from
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

PROTOCOL = 1
HANDLE = "local"
ORIGIN = "digest://app"
FOLDERS = (("MVP_HOME", "state"), ("MVP_INBOX", "inbox"), ("MVP_DERIVED_HOME", "derived"),
           ("MVP_LEDGER_HOME", "accounting"))
# What a desktop start turns on. Each is accepted by both founders and needs no line the consent text lacks.
# Left off on purpose: MVP_BOARD_AGENTS and MVP_APP_PROJECTS (the consent text does not name board notes or a
# project's texts yet), MVP_BRAIN_SUGGEST and MVP_BRAIN_SCOPE (not measured to their bars).
SWITCHES = {"MVP_BRAIN": "1", "MVP_SMART": "1", "MVP_BRAIN_PEOPLE": HANDLE, "MVP_SESSIONS_LIVE": "1",
            "MVP_DIGESTS": "1", "MVP_TASKS": "1", "MVP_APP_PICKERS": "1", "MVP_HISTORY_DELETE": "1",
            "MVP_WEB_OFFER": "1"}
# Limits of a desktop start. The person pays with their own keys on their own computer, so the founders' "two
# library builds a day" (a guard on the founders' spend) does not fit: an import can be tried again the same day.
# What still holds: one build's own cost cap, the same export is never built twice, and the Claude limit below
# (the figure scripts/dev.sh uses for testing).
LIMITS = {"MVP_IMPORTS_PER_DAY": "20", "MVP_CLAUDE_CAP_USD": "25"}

# Nothing named MVP_* is taken from the shell's environment: a founder's terminal must not leak into a packaged
# start. The one thing a shell may say that way is "0" for a switch above, to turn that part off.
def scrub(env):
    for name in [k for k in env if k.startswith("MVP_")]:
        if not (name in SWITCHES and env[name] == "0"):
            del env[name]


class Refused(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code, self.message = code, message


def bind_profile(folder, origin=ORIGIN, environ=None):
    """Fixes every writable location and the desktop's own settings in the environment. Must run before any module
    of the backend is imported (config.py reads its folders as it loads). -> (profile path, first run?)."""
    env = os.environ if environ is None else environ
    root = os.path.abspath(folder)
    marker = os.path.join(root, "profile.json")
    first = not os.path.exists(marker)
    if first and os.path.isdir(root) and os.listdir(root):
        raise Refused("profile_unknown", "That folder holds something else. A new profile needs an empty folder.")
    if not first:
        try:
            with open(marker, encoding="utf-8") as f:
                kept = json.load(f)
        except (OSError, ValueError):
            raise Refused("profile_damaged", "This profile cannot be read.") from None
        if not isinstance(kept, dict) or kept.get("handle") != HANDLE or kept.get("version") != 1:
            raise Refused("profile_damaged", "This profile is of a kind this build does not open.")
        if not os.path.isfile(os.path.join(root, "state", "mvp.sqlite")):
            raise Refused("profile_damaged", "This profile's database is missing. Nothing was replaced.")
    scrub(env)
    for name, sub in FOLDERS:
        path = os.path.join(root, sub)
        os.makedirs(path, mode=0o700, exist_ok=True)
        env[name] = path
    env["MVP_LIBRARY_ROOT"] = os.path.join(root, "state", "libraries")
    os.makedirs(env["MVP_LIBRARY_ROOT"], mode=0o700, exist_ok=True)
    try:
        os.chmod(root, 0o700)
    except OSError:
        pass
    env.update({"MVP_DESKTOP": "1", "MVP_APP_API": "1", "MVP_APP_HANDLE": HANDLE, "MVP_APP_ORIGINS": origin})
    for k, v in SWITCHES.items():
        env.setdefault(k, v)
    env.update(LIMITS)
    return root, first


def _first_run(root, tz):
    """The profile's one person, on an empty library (core.load_people makes it), and the marker last."""
    from zoneinfo import ZoneInfo
    try:
        ZoneInfo(tz)
    except Exception:  # noqa: BLE001
        tz = "UTC"
    people = os.path.join(root, "state", "people.json")
    if not os.path.exists(people):
        with open(people, "w", encoding="utf-8") as f:
            json.dump({HANDLE: {"name": None, "timezone": tz}}, f)


def _mark(root):
    marker = os.path.join(root, "profile.json")
    if not os.path.exists(marker):
        from datetime import datetime, timezone
        with open(marker, "w", encoding="utf-8") as f:
            json.dump({"version": 1, "handle": HANDLE, "created": datetime.now(timezone.utc).isoformat()}, f)


KEYS = ("OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GEMINI_API_KEY", "YOUTUBE_API_KEY")


def read_start(stream):
    """The shell's first line -> (secret, {key name: key}). Only the names in KEYS are taken."""
    line = stream.readline()
    try:
        said = json.loads(line)
        secret, keys = said.get("secret"), said.get("keys") or {}
    except (ValueError, AttributeError):
        secret, keys = None, {}
    if not isinstance(secret, str) or len(secret) < 32:
        raise Refused("no_secret", "No launch secret came on the pipe.")
    if not isinstance(keys, dict):
        keys = {}
    return secret, {k: v for k, v in keys.items() if k in KEYS and isinstance(v, str) and v.strip()}


def read_secret(stream):
    return read_start(stream)[0]


def bind_keys(keys, environ=None):
    """The person's keys, as the shell holds them, and no key of the shell's own environment: a founder's terminal
    must not pay for, or read, a tester's library."""
    env = os.environ if environ is None else environ
    for name in [k for k in env if k.endswith("_API_KEY")]:
        del env[name]
    env.update(keys)


def main(argv=None, stdin=None, control=None):
    ap = argparse.ArgumentParser(description="The backend, as a desktop shell starts it.")
    ap.add_argument("--profile", required=True, help="the one folder everything is written to")
    ap.add_argument("--origin", default=ORIGIN, help="the one origin of the installed app")
    ap.add_argument("--timezone", default="UTC", help="a first run's time zone (the person can change it)")
    a = ap.parse_args(argv)
    stdin = stdin or sys.stdin
    if control is None:
        # the control lines keep the real stdout; anything else that prints goes to stderr
        control = os.fdopen(os.dup(sys.stdout.fileno()), "w", encoding="utf-8")
        sys.stdout = sys.stderr
    lock = threading.Lock()

    def say(**event):
        with lock:
            control.write(json.dumps(event) + "\n")
            control.flush()

    try:
        secret, keys = read_start(stdin)
        root, first = bind_profile(a.profile, a.origin)
        bind_keys(keys)
    except Refused as e:
        say(event="error", code=e.code, message=e.message)
        return 3
    # ---- only now the backend's own modules: their folders are fixed
    from mvp import config
    from mvp.channels.desktop import DesktopChannel
    from mvp.core import Bot
    from mvp.runtime import Runtime, report
    from mvp.store import Store
    if first:
        _first_run(root, a.timezone)
    store = Store(config.DB)
    channel = DesktopChannel(secret, port=0)
    bot = Bot(channel, store=store, clock=channel.clock)
    channel.attach(bot)
    bot.load_people()
    if store.person(HANDLE) is None:
        say(event="error", code="profile_damaged", message="This profile has no person. Nothing was replaced.")
        return 3
    _mark(root)
    rt = Runtime(bot, channel)
    say(event="listening", protocol=PROTOCOL, port=channel.port, build=config.BUILD)

    def load():
        for row in store.q("SELECT DISTINCT library FROM people"):
            try:
                if bot.view(row["library"]).items:      # an empty library has no search engine to start
                    bot.pool.get(row["library"])
            except Exception as e:  # noqa: BLE001
                report(e)
                channel.problem = "The library did not load."
        channel.ready = True
        say(event="ready")
        try:
            from mvp import brainwire
            brainwire.warm_start(bot)
        except Exception:  # noqa: BLE001 - warming is a convenience
            pass

    def watch():
        """The shell's pipe: closed, or a quit, ends this process the same way."""
        try:
            for line in stdin:
                try:
                    if json.loads(line).get("cmd") == "quit":
                        break
                except (ValueError, AttributeError):
                    continue
        except (OSError, ValueError):
            pass
        rt.stop_flag.set()
        rt.tick_now.set()

    threading.Thread(target=load, daemon=True, name="desktop-load").start()
    threading.Thread(target=watch, daemon=True, name="desktop-pipe").start()
    rt.run_forever()          # returns once stop_flag is set; its own `finally` closes the listener and the engines
    say(event="stopped")
    return 0


if __name__ == "__main__":
    if not __package__:
        from mvp.desktop import main as _main     # one copy of the module, whichever way it was started
        sys.exit(_main())
    sys.exit(main())
