#!/bin/sh
# One-time Cloudflare setup for production (docs/deploy.md). Safe to repeat: each step checks
# first and only creates what is missing. Never prints secrets or the connection string.
set -eu

cd "$(dirname "$0")/.."

. scripts/prod-vars.sh

BUCKET=gif-share-gifs
HYPERDRIVE=gif-share-db
export WRANGLER_HIDE_BANNER=true

main() {
  require_login
  # Both read first, so a missing value stops the script before it changes anything.
  database_url=$(read_database_url)
  resend_api_key=$(read_resend_api_key)
  ensure_bucket
  ensure_hyperdrive "$database_url"
  ensure_auth_secret
  ensure_resend_key "$resend_api_key"
}

require_login() {
  wrangler whoami --json >/dev/null 2>&1 || fail "Run 'pnpm --dir apps/api exec wrangler login' first."
  echo "Signed in to Cloudflare."
}

ensure_bucket() {
  if wrangler r2 bucket info "$BUCKET" >/dev/null 2>&1; then
    echo "R2 bucket $BUCKET exists."
  else
    echo "Creating R2 bucket $BUCKET."
    wrangler r2 bucket create "$BUCKET" >/dev/null
  fi
}

# Caching stays off: Hyperdrive would otherwise answer repeated reads from a cache for up to a
# minute, so a deleted GIF's link or a revoked session could keep working.
ensure_hyperdrive() {
  id=$(hyperdrive_id)
  if [ -z "$id" ]; then
    echo "Creating Hyperdrive config $HYPERDRIVE (caching disabled)."
    wrangler hyperdrive create "$HYPERDRIVE" --connection-string="$1" --caching-disabled >/dev/null
    id=$(hyperdrive_id)
  else
    echo "Hyperdrive config $HYPERDRIVE exists; making sure caching is disabled."
    wrangler hyperdrive update "$id" --caching-disabled >/dev/null
  fi
  echo
  echo "Hyperdrive ID: $id"
  echo "Put it in env.production.hyperdrive in apps/api/wrangler.jsonc if it is not there yet."
  echo "After changing the Neon password, update $PROD_VARS and run:"
  echo "  pnpm --dir apps/api exec wrangler hyperdrive update $id --connection-string=\"<new URL>\""
  echo
}

# The ID of the named config, read from the table `hyperdrive list` prints.
hyperdrive_id() {
  wrangler hyperdrive list 2>/dev/null | grep " $HYPERDRIVE " | grep -oE '[0-9a-f]{32}' | head -n 1
}

# A new random secret, set only once: replacing it would sign every user out.
# If the API Worker does not exist yet, wrangler creates an empty one to hold the secret.
ensure_auth_secret() {
  if wrangler secret list --env production 2>/dev/null | grep -q '"BETTER_AUTH_SECRET"'; then
    echo "BETTER_AUTH_SECRET is set."
  else
    echo "Setting a new BETTER_AUTH_SECRET."
    openssl rand -base64 32 | wrangler secret put BETTER_AUTH_SECRET --env production >/dev/null
  fi
}

# Copies the key from .prod.vars into a Worker secret, once. It goes through stdin, so it never
# appears in the process list or the output. `wrangler deploy` refuses to publish without it.
ensure_resend_key() {
  if wrangler secret list --env production 2>/dev/null | grep -q '"RESEND_API_KEY"'; then
    echo "RESEND_API_KEY is set. To replace it, update $PROD_VARS and run:"
    echo "  pnpm --dir apps/api exec wrangler secret delete RESEND_API_KEY --env production"
    echo "  pnpm release:bootstrap"
  else
    echo "Setting RESEND_API_KEY from $PROD_VARS."
    printf '%s' "$1" | wrangler secret put RESEND_API_KEY --env production >/dev/null
  fi
}

# The API package's wrangler, run in apps/api so it reads that wrangler.jsonc.
wrangler() {
  pnpm --dir apps/api exec wrangler "$@"
}

main "$@"
