# Shared by release.sh and release-bootstrap.sh. Source it from the repository root.

PROD_VARS=apps/api/.prod.vars

# Prints DATABASE_URL from .prod.vars: Neon's direct connection string.
read_database_url() {
  url=$(read_prod_var DATABASE_URL)
  case "$url" in
    "") fail "Set DATABASE_URL in $PROD_VARS." ;;
    *-pooler.*) fail "Use Neon's direct connection string (without -pooler) in $PROD_VARS." ;;
  esac
  printf '%s' "$url"
}

# Prints RESEND_API_KEY from .prod.vars: the key production sends account email with.
read_resend_api_key() {
  key=$(read_prod_var RESEND_API_KEY)
  case "$key" in
    "") fail "Set RESEND_API_KEY in $PROD_VARS (docs/deploy.md, Email)." ;;
    re_*) printf '%s' "$key" ;;
    *) fail "RESEND_API_KEY in $PROD_VARS should start with re_. Copy it again from Resend." ;;
  esac
}

# Prints one value from .prod.vars, ignoring the same name in the environment. Read with Node,
# because values such as connection strings contain characters the shell would interpret.
read_prod_var() {
  if [ ! -f "$PROD_VARS" ]; then
    fail "Missing $PROD_VARS. Copy $PROD_VARS.example and fill it in (docs/deploy.md)."
  fi
  env -u "$1" node -e \
    'process.loadEnvFile(process.argv[1]); process.stdout.write(process.env[process.argv[2]] ?? "")' \
    "$PROD_VARS" "$1"
}

fail() {
  echo "$1" >&2
  exit 1
}
