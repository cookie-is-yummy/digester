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
export MVP_APP_PROJECTS="${MVP_APP_PROJECTS:-1}"  # a project's instructions and plain texts reach its chats (A-041); on the terms of A-053
export MVP_APP_PICKERS="${MVP_APP_PICKERS:-1}"    # the model and effort pickers are followed: Opus (Medium at most), Sonnet, Haiku
export MVP_HISTORY_DELETE="${MVP_HISTORY_DELETE:-1}"  # a person can delete their history by date (A-054, accepted by both)
export MVP_WEB_OFFER="${MVP_WEB_OFFER:-1}"        # an "Allow web search" card under an answer (A-062, accepted by both; eval 68 of 68 on 16 Dec)
export MVP_CONSENT_ASSUMED="${MVP_CONSENT_ASSUMED:-1}"  # no consent text: onboarding will ask (A-053). Founders and demo accounts only; set 0 for anyone else
export MVP_CLAUDE_CAP_USD="${MVP_CLAUDE_CAP_USD:-25}"  # all Claude spend on this computer, evals included; the code's own default is 10
# Left off: MVP_TASK_ACTIONS (a task that waits for a yes before it acts): one eval row still fails.
[ -d "$ROOT/app/node_modules" ] || ( cd "$ROOT/app" && npm ci )
PY="${PYTHON:-$(command -v python3 || command -v python)}"
if curl -s -o /dev/null http://127.0.0.1:8765/ 2>/dev/null; then
  echo "Port 8765 is already in use: stop the other backend (or the combined check) first."; exit 1
fi
if curl -s -o /dev/null http://localhost:5173/ 2>/dev/null; then
  echo "Port 5173 is already in use: stop the other copy of the app (npm run dev) first."
  echo "The backend only answers pages on port 5173, so the app must run there."; exit 1
fi
( cd "$ROOT/experiments" && exec "$PY" -m mvp.bot --channel web ) &
BACK=$!
trap 'kill $BACK 2>/dev/null; wait 2>/dev/null' EXIT INT TERM
# The app is only started once the backend answers for this person: otherwise every page says "Failed to fetch".
code=000; unknown=0
for _ in $(seq 1 90); do
  kill -0 $BACK 2>/dev/null || { echo; echo "The backend stopped while starting. Its last lines are above."; exit 1; }
  code=$(curl -s -o /dev/null -w '%{http_code}' -H 'Origin: http://localhost:5173' http://127.0.0.1:8765/app/status || true)
  [ "$code" = 200 ] && break
  # 503: it is up, and serves nobody by this name. On a busy computer that is also what it says for the first
  # seconds, before people.json is read, so it only counts once it has been said for 15 seconds.
  if [ "$code" = 503 ]; then unknown=$((unknown + 1)); [ "$unknown" -ge 15 ] && break; fi
  sleep 1
done
if [ "$code" != 200 ]; then
  echo; echo "The backend does not answer for \"$HANDLE\" (status $code)."
  echo "Check that data/mvp/people.json has an entry named exactly \"$HANDLE\" (RUNNING.md, steps 3 and 4)."; exit 1
fi
echo; echo "Backend ready for $HANDLE. Open http://localhost:5173"; echo
# What Claude has cost on this computer so far, against the limit: at the limit the chat and the searches stop.
( cd "$ROOT/experiments" && "$PY" -c 'from mvp import llm, config
s, c = llm.spent_claude(), config.CLAUDE_CAP_USD
print(f"Claude spend so far: ${s:.2f} of the ${c:.2f} limit (MVP_CLAUDE_CAP_USD)." + (" The limit is reached: start again with a higher one." if s + config.TOTAL_CAP_MARGIN_USD >= c else ""))' ) || true
echo
cd "$ROOT/app" && npx vite --mode backend --port 5173 --strictPort
