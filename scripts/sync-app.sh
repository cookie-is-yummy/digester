#!/usr/bin/env bash
# Bring the app branch's newer commits into this branch. Neither branch is deleted or rewritten: the app goes on
# being built on its own branch, and this is run again whenever it has moved.
#   scripts/sync-app.sh [branch]     default: origin/claude/adoring-mendel-0juis3
# Files both branches have (AGENTS.md, docs/00 to docs/10, docs/amendments.md ...) keep this branch's copy
# (.gitattributes, merge=ours); the app branch's amendments are copied to docs/app-amendments.md to read beside ours.
set -eu
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
BRANCH="${1:-origin/claude/adoring-mendel-0juis3}"
[ -z "$(git status --porcelain)" ] || { echo "commit or stash your changes first"; exit 1; }
git config merge.ours.driver true
git fetch origin "${BRANCH#origin/}"
git merge --no-edit "$BRANCH" || { echo "the merge stopped: fix the files git lists, then 'git commit'"; exit 1; }
git show "$BRANCH:docs/amendments.md" > docs/app-amendments.md
if [ -n "$(git status --porcelain docs/app-amendments.md)" ]; then
  git add docs/app-amendments.md && git commit -m "The app branch's amendments, as of $(git rev-parse --short "$BRANCH")"
fi
echo "merged $(git rev-parse --short "$BRANCH"). Now run: scripts/check-combined.sh"
