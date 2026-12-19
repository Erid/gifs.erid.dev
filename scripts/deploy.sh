#!/bin/sh
# Migrates Neon and deploys both apps to https://gifs.erid.dev (web) and https://api.gifs.erid.dev
# (API), then checks them. Run by `pnpm release` on a maintainer's machine and by the deploy job in
# .github/workflows/ci.yml, after checks have passed. Stops at the first failing step.
#
# Needs DATABASE_URL (Neon's direct connection string) and a signed-in wrangler: `wrangler login`
# locally, CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in CI. Never prints the connection string.
set -eu

cd "$(dirname "$0")/.."

WEB_URL=https://gifs.erid.dev
API_URL=https://api.gifs.erid.dev
. scripts/prod-vars.sh

main() {
  require_direct_database_url "${DATABASE_URL:-}" "the DATABASE_URL environment variable"
  require_hyperdrive_id
  require_cloudflare_login

  echo "Deploying $(git rev-parse --short HEAD): $(git log -1 --format=%s)"
  # Migrations go first, so new code never meets an old schema. Keep them additive (docs/deploy.md).
  step "Migrating the production database" pnpm db:migrate
  # `run` is required: a bare `pnpm deploy` is pnpm's own command, not the package script.
  step "Deploying the API" pnpm --filter api run deploy
  step "Building the web app" pnpm --filter web build:production
  step "Deploying the web app" pnpm --filter web run deploy
  step "Checking the API" curl_quietly "$API_URL/health"
  step "Checking the web app" check_web_app
  echo
  echo "Deployed. Open $WEB_URL"
}

require_hyperdrive_id() {
  if grep -q '00000000000000000000000000000000' apps/api/wrangler.jsonc; then
    fail "Paste the Hyperdrive ID from 'pnpm release:bootstrap' into apps/api/wrangler.jsonc."
  fi
}

# Checked before migrating, so a deploy that can't reach Cloudflare leaves the database alone.
require_cloudflare_login() {
  pnpm --dir apps/api exec wrangler whoami --json >/dev/null 2>&1 ||
    fail "Sign wrangler in: CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in CI, 'wrangler login' locally."
}

step() {
  label=$1
  shift
  echo
  echo "==> $label"
  "$@"
}

# A new custom domain gets its certificate a few minutes after the first deploy (about five for
# api.gifs.erid.dev), so retry for up to about six minutes.
curl_quietly() {
  curl --fail --silent --show-error --retry 36 --retry-delay 10 --retry-all-errors "$1"
}

check_web_app() {
  curl_quietly "$WEB_URL/" | grep -q '<div id="root">' || fail "$WEB_URL/ did not return the app."
  # A made-up token: the web Worker must reach the API through its binding to answer 404.
  status=$(curl --silent --output /dev/null --write-out '%{http_code}' "$WEB_URL/s/$(printf 'A%.0s' $(seq 43))")
  [ "$status" = 404 ] || fail "$WEB_URL/s/<token> answered $status instead of the dead-link page's 404."
}

main "$@"
