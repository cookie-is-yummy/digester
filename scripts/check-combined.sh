#!/usr/bin/env bash
# The app and the backend together, with no keys and no real data: the backend's app routes with its own test
# fixtures (a made-up library, fake models), the app built against them, and the app's browser checks.
#   scripts/check-combined.sh              every check
#   CHECK_DESKTOP=1 scripts/check-combined.sh   the same checks on the desktop build, through the stand-in shell (A-063)
#   CHECK_ELECTRON=1 scripts/check-combined.sh  the same checks on the real Electron window (desktop/), then the shell's own
#   scripts/check-combined.sh boards chat  only these (boards chat delete history idle plugins rules scroll stop track tracker workspace; delete runs last: it removes part of the library)
# Needs: python with experiments/mvp/requirements.txt, experiments/demo/requirements.txt and pytest; node;
# `npm ci` run once in app/; Playwright with a Chromium. The browser may reach this computer only (offline.cjs).
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${CHECK_OUT:-$(mktemp -d)}"
PORT=8765
[ "${CHECK_ELECTRON:-}" = 1 ] && CHECK_DESKTOP=1   # the Electron window needs everything the stand-in run has
CHECKS=("$@"); [ ${#CHECKS[@]} -eq 0 ] && CHECKS=(history chat stop scroll workspace plugins tracker rules boards offer web track idle delete)   # history first: it reads the imported sessions before any is measured
mkdir -p "$OUT/shots" "$OUT/files/folder"
rm -f "$OUT/port" "$OUT/stop"
cleanup() { touch "$OUT/stop"; [ -n "${PREVIEW:-}" ] && { pkill -P "$PREVIEW" 2>/dev/null; kill "$PREVIEW" 2>/dev/null; }; wait 2>/dev/null; }
# a server left on 4173 by an earlier run would answer the checks in place of this build
curl -s -o /dev/null http://127.0.0.1:4173/ && { echo "port 4173 is in use: stop what holds it first"; exit 1; }
trap cleanup EXIT

# made-up files for the workspace check
echo "Weeknight cooking: made-up notes for the check." > "$OUT/files/notes.txt"
printf '%%PDF-1.4\n%% made-up\n' > "$OUT/files/plan.pdf"
for i in $(seq 1 8); do head -c 190000 /dev/zero | tr '\0' 'a' > "$OUT/files/folder/recipe-$i.md"; done

SECRET=""
if [ "${CHECK_DESKTOP:-}" = 1 ]; then PORT=0; SECRET="$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"; fi
echo "== backend (fixtures, fake models) on ${PORT/#0/a port the system gives}"
( cd "$ROOT/app" && HARNESS_DESKTOP_SECRET="$SECRET" HARNESS_EXP="$ROOT/experiments" HARNESS_PORT=$PORT HARNESS_PORT_FILE="$OUT/port" \
    HARNESS_STOP_FILE="$OUT/stop" python -m pytest -q -s e2e/backend/harness_test.py -p no:cacheprovider \
    --rootdir="$ROOT/experiments" -c /dev/null > "$OUT/backend.log" 2>&1 ) &
for _ in $(seq 1 120); do [ -s "$OUT/port" ] && break; sleep 1; done
[ -s "$OUT/port" ] || { echo "the backend did not start: $OUT/backend.log"; exit 1; }

if [ "${CHECK_DESKTOP:-}" = 1 ]; then
  # The desktop build through the stand-in shell (A-063): one address for the page and for /app, the backend
  # behind a secret on a port the system gave. The same checks must pass as in the browser's build.
  echo "== app build (mode desktop) and the stand-in shell on 4173"
  ( cd "$ROOT/app" && npx vite build --mode desktop > "$OUT/build.log" 2>&1 ) \
    || { echo "the app did not build: $OUT/build.log"; exit 1; }
  ( cd "$ROOT/app" && SHELL_ATTACH_PORT="$(cat "$OUT/port")" SHELL_ATTACH_SECRET="$SECRET" \
      exec node e2e/desktop/shell.cjs --port 4173 > "$OUT/preview.log" 2>&1 ) &
  PREVIEW=$!
  export APP_URL=http://127.0.0.1:4173/ BACKEND_URL=http://127.0.0.1:4173
else
echo "== app build (mode backend) and preview on 4173"
# VITE_HISTORY_DELETE: the harness serves delete by date (A-054); .env.backend sets it too
( cd "$ROOT/app" && VITE_HISTORY_DELETE=1 npx vite build --mode backend --outDir dist-live > "$OUT/build.log" 2>&1 ) \
  || { echo "the app did not build: $OUT/build.log"; exit 1; }
( cd "$ROOT/app" && exec node node_modules/.bin/vite preview --mode backend --outDir dist-live --port 4173 --strictPort > "$OUT/preview.log" 2>&1 ) &
PREVIEW=$!
fi
for _ in $(seq 1 30); do curl -s -o /dev/null http://localhost:4173/ && break; sleep 1; done

# How one check is run: in a browser tab, or (CHECK_ELECTRON=1) on the real Electron window, where the page is on
# digest://app and a check's own requests from Node go by the stand-in on 4173. Needs `npm ci` in desktop/ and a
# display (xvfb-run where there is none). CHECK_NO_SANDBOX=1 only where Chromium's sandbox cannot run.
run_check() {
  if [ "${CHECK_ELECTRON:-}" = 1 ]; then
    X=(); [ -z "${DISPLAY:-}" ] && command -v xvfb-run >/dev/null && X=(xvfb-run -a -s "-screen 0 1920x1200x24")
    DIGESTR_ATTACH_PORT="$(cat "$OUT/port")" DIGESTR_ATTACH_SECRET="$SECRET" SHIM_NO_SANDBOX="${CHECK_NO_SANDBOX:-}" \
      SHIM_RELAY=http://127.0.0.1:4173 APP_URL=digest://app/ BACKEND_URL=digest://app CHECK_NO_FULFIL=1 \
      "${X[@]}" node --require ../desktop/tests/electron-shim.cjs "$@"
  else
    node --require ./e2e/backend/offline.cjs "$@"
  fi
}
fail=0
for c in "${CHECKS[@]}"; do
  extra=(); [ "$c" = workspace ] && extra=("$OUT/files")
  # idle moves the page's clock, which Playwright cannot do on an Electron window
  [ "${CHECK_ELECTRON:-}" = 1 ] && [ "$c" = idle ] && { echo "== idle: not on the Electron window (it needs a made-up clock)"; continue; }
  echo "== $c"
  if ( cd "$ROOT/app" && run_check "e2e/backend/live-$c.cjs" "$OUT/shots" "${extra[@]}" ) \
       > "$OUT/$c.log" 2>&1; then
    echo "passed: $(grep -c "^ok " "$OUT/$c.log") checks"
  else
    fail=1; echo "FAILED: $OUT/$c.log"; tail -n 6 "$OUT/$c.log"
  fi
done
if [ "${CHECK_ELECTRON:-}" = 1 ] && [ $# -eq 0 ]; then
  # the shell itself on the backend's real entry: window, keys form, restart, Quit
  echo "== shell (Electron on the real entry)"
  X=(); [ -z "${DISPLAY:-}" ] && command -v xvfb-run >/dev/null && X=(xvfb-run -a -s "-screen 0 1920x1200x24")
  if ( cd "$ROOT/desktop" && SHIM_NO_SANDBOX="${CHECK_NO_SANDBOX:-}" "${X[@]}" node tests/shell-check.cjs "$OUT/shots" ) > "$OUT/shell.log" 2>&1; then
    echo "passed: $(grep -c "^ok " "$OUT/shell.log") checks"
  else
    fail=1; echo "FAILED: $OUT/shell.log"; grep "^FAIL" "$OUT/shell.log" | head -n 6
  fi
fi
if [ "${CHECK_DESKTOP:-}" = 1 ] && [ $# -eq 0 ]; then
  # the backend's real desktop entry, started by the stand-in shell in an empty profile folder (no fixtures)
  echo "== desktop (the real entry: first run, restart, stop)"
  if ( cd "$ROOT/app" && env -u OPENAI_API_KEY -u GEMINI_API_KEY -u YOUTUBE_API_KEY -u ANTHROPIC_API_KEY \
         node --require ./e2e/backend/offline.cjs e2e/desktop/live-desktop.cjs "$OUT/desktop" ) > "$OUT/desktop.log" 2>&1; then
    echo "passed: $(grep -c "^ok " "$OUT/desktop.log") checks"
  else
    fail=1; echo "FAILED: $OUT/desktop.log"; tail -n 6 "$OUT/desktop.log"
  fi
fi
echo "logs and screenshots: $OUT"
exit $fail
