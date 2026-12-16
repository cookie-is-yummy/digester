#!/usr/bin/env bash
# The app and the backend together, with no keys and no real data: the backend's app routes with its own test
# fixtures (a made-up library, fake models), the app built against them, and the app's browser checks.
#   scripts/check-combined.sh              every check
#   scripts/check-combined.sh boards chat  only these (boards chat delete history idle plugins rules scroll stop track tracker workspace; delete runs last: it removes part of the library)
# Needs: python with experiments/mvp/requirements.txt, experiments/demo/requirements.txt and pytest; node;
# `npm ci` run once in app/; Playwright with a Chromium. The browser may reach this computer only (offline.cjs).
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${CHECK_OUT:-$(mktemp -d)}"
PORT=8765
CHECKS=("$@"); [ ${#CHECKS[@]} -eq 0 ] && CHECKS=(history chat stop scroll workspace plugins tracker rules boards offer web track idle delete)   # history first: it reads the imported sessions before any is measured
mkdir -p "$OUT/shots" "$OUT/files/folder"
rm -f "$OUT/port" "$OUT/stop"
cleanup() { touch "$OUT/stop"; [ -n "${PREVIEW:-}" ] && kill "$PREVIEW" 2>/dev/null; wait 2>/dev/null; }
trap cleanup EXIT

# made-up files for the workspace check
echo "Weeknight cooking: made-up notes for the check." > "$OUT/files/notes.txt"
printf '%%PDF-1.4\n%% made-up\n' > "$OUT/files/plan.pdf"
for i in $(seq 1 8); do head -c 190000 /dev/zero | tr '\0' 'a' > "$OUT/files/folder/recipe-$i.md"; done

echo "== backend (fixtures, fake models) on $PORT"
( cd "$ROOT/app" && HARNESS_EXP="$ROOT/experiments" HARNESS_PORT=$PORT HARNESS_PORT_FILE="$OUT/port" \
    HARNESS_STOP_FILE="$OUT/stop" python -m pytest -q -s e2e/backend/harness_test.py -p no:cacheprovider \
    --rootdir="$ROOT/experiments" -c /dev/null > "$OUT/backend.log" 2>&1 ) &
for _ in $(seq 1 120); do [ -s "$OUT/port" ] && break; sleep 1; done
[ -s "$OUT/port" ] || { echo "the backend did not start: $OUT/backend.log"; exit 1; }

echo "== app build (mode backend) and preview on 4173"
# VITE_HISTORY_DELETE: the harness serves delete by date (A-054); .env.backend sets it too
( cd "$ROOT/app" && VITE_HISTORY_DELETE=1 npx vite build --mode backend --outDir dist-live > "$OUT/build.log" 2>&1 ) \
  || { echo "the app did not build: $OUT/build.log"; exit 1; }
( cd "$ROOT/app" && exec npx vite preview --mode backend --outDir dist-live --port 4173 --strictPort > "$OUT/preview.log" 2>&1 ) &
PREVIEW=$!
for _ in $(seq 1 30); do curl -s -o /dev/null http://localhost:4173/ && break; sleep 1; done

fail=0
for c in "${CHECKS[@]}"; do
  extra=(); [ "$c" = workspace ] && extra=("$OUT/files")
  echo "== $c"
  if ( cd "$ROOT/app" && node --require ./e2e/backend/offline.cjs "e2e/backend/live-$c.cjs" "$OUT/shots" "${extra[@]}" ) \
       > "$OUT/$c.log" 2>&1; then
    echo "passed: $(grep -c "^ok " "$OUT/$c.log") checks"
  else
    fail=1; echo "FAILED: $OUT/$c.log"; tail -n 6 "$OUT/$c.log"
  fi
done
echo "logs and screenshots: $OUT"
exit $fail
