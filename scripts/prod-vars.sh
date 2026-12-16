# Shared by release.sh and release-bootstrap.sh. Source it from the repository root.

PROD_VARS=apps/api/.prod.vars

# Prints DATABASE_URL from .prod.vars: Neon's direct connection string. Read with Node, because
# connection strings contain characters such as '&' that the shell would interpret.
read_database_url() {
  if [ ! -f "$PROD_VARS" ]; then
    fail "Missing $PROD_VARS. Copy $PROD_VARS.example and add the Neon connection string."
  fi
  url=$(env -u DATABASE_URL node -e \
    'process.loadEnvFile(process.argv[1]); process.stdout.write(process.env.DATABASE_URL ?? "")' \
    "$PROD_VARS")
  case "$url" in
    "") fail "Set DATABASE_URL in $PROD_VARS." ;;
    *-pooler.*) fail "Use Neon's direct connection string (without -pooler) in $PROD_VARS." ;;
  esac
  printf '%s' "$url"
}

fail() {
  echo "$1" >&2
  exit 1
}
