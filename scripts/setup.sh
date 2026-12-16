#!/bin/sh
# Prepares a local environment. Safe to run repeatedly; never deletes data.
set -eu

cd "$(dirname "$0")/.."

create_dev_vars() {
  target=apps/api/.dev.vars
  if [ -f "$target" ]; then
    echo "Keeping existing $target."
    return
  fi
  secret=$(openssl rand -base64 32)
  sed "s|^BETTER_AUTH_SECRET=.*|BETTER_AUTH_SECRET=$secret|" apps/api/.dev.vars.example > "$target"
  echo "Created $target with a new auth secret."
}

create_dev_vars
pnpm services:up
pnpm db:migrate
pnpm generate
pnpm e2e:install

echo
echo "Setup complete. Run 'pnpm dev', then open http://localhost:5173."
