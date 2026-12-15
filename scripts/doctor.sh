#!/bin/sh
set -eu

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
