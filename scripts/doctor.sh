#!/bin/sh
# Checks local prerequisites without creating containers or changing data.
set -eu

if ! command -v node >/dev/null 2>&1; then
  echo "Install Node.js 24 or later, then retry." >&2
  exit 1
fi

node_major=$(node -p 'process.versions.node.split(".")[0]')
if [ "$node_major" -lt 24 ]; then
  echo "Node.js $(node --version) found. Install Node.js 24 or later, then retry." >&2
  exit 1
fi
echo "Node.js $(node --version) is available."

if ! command -v pnpm >/dev/null 2>&1; then
  echo "Install pnpm (for example with 'corepack enable pnpm'), then retry." >&2
  exit 1
fi
echo "pnpm $(pnpm --version) is available."

if ! command -v docker >/dev/null 2>&1; then
  echo "Install Docker Desktop or Docker Engine with Compose v2 or later, then retry." >&2
  exit 1
fi

if ! docker compose version; then
  echo "Install the Docker Compose plugin and retry." >&2
  exit 1
fi

if ! docker info >/dev/null; then
  echo "Start Docker and check access to the current Docker context, then retry." >&2
  exit 1
fi

echo "Docker and Compose are available."
