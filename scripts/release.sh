#!/bin/sh
# Releases the committed revision from a maintainer's machine: checks it, then runs the same
# deploy as CI (scripts/deploy.sh) with the connection string from apps/api/.prod.vars.
# Run the one-time setup in docs/deploy.md first. Stops at the first failing step.
set -eu

cd "$(dirname "$0")/.."

. scripts/prod-vars.sh

main() {
  require_clean_tree
  database_url=$(read_database_url)

  echo "Releasing $(git rev-parse --short HEAD): $(git log -1 --format=%s)"
  echo
  echo "==> Running checks"
  pnpm check
  echo
  DATABASE_URL="$database_url" sh scripts/deploy.sh
}

require_clean_tree() {
  if [ -n "$(git status --porcelain)" ]; then
    fail "Commit or stash your changes first, so the release matches a known revision."
  fi
}

main "$@"
