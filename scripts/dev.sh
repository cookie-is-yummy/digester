#!/usr/bin/env bash
# The backend and the app together on this computer, for a founder to use with their own library.
#   scripts/dev.sh <handle>      the person whose library the app shows (the folder under data/)
# The backend listens on 8765 and the app on 5173. Keys come from the environment, as for the bot
# (experiments/STATE.md says which); none is written here. Ctrl-C stops both.
# Switches: each line below turns one part on. Take a line out, or set it to 0 before calling, to leave it off.
set -eu
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
HANDLE="${1:-${MVP_APP_HANDLE:-}}"
[ -n "$HANDLE" ] || { echo "usage: scripts/dev.sh <handle>"; exit 2; }
export MVP_APP_API=1 MVP_APP_HANDLE="$HANDLE" MVP_BRAIN="${MVP_BRAIN:-1}" MVP_SMART="${MVP_SMART:-1}"
export MVP_BRAIN_PEOPLE="${MVP_BRAIN_PEOPLE:-$HANDLE}"   # the chat core answers this person
export MVP_DIGESTS="${MVP_DIGESTS:-1}"            # a session's digest, on request (A-042)
export MVP_SESSIONS_LIVE="${MVP_SESSIONS_LIVE:-1}"  # sessions the app measures (A-043)
export MVP_BOARD_AGENTS="${MVP_BOARD_AGENTS:-1}"  # the board's three helpers (A-048); founders only: the consent text does not name board notes yet
export MVP_TASKS="${MVP_TASKS:-1}"                # scheduled tasks that read and answer (A-045)
export MVP_MEMORY_TIDY="${MVP_MEMORY_TIDY:-1}"    # "tidy" on the context page
# Left off: MVP_TASK_ACTIONS (a task that waits for a yes before it acts): one eval row still fails.
[ -d "$ROOT/app/node_modules" ] || ( cd "$ROOT/app" && npm ci )
( cd "$ROOT/experiments" && exec python -m mvp.bot --channel web ) &
BACK=$!
trap 'kill $BACK 2>/dev/null; wait 2>/dev/null' EXIT INT TERM
cd "$ROOT/app" && npx vite --mode backend
