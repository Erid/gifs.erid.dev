import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { parseEnv } from "node:util"

const apiRoot = join(import.meta.dirname, "..")

/**
 * The Postgres connection string for scripts and test setup.
 * - `local`: `DATABASE_URL` from the environment (CI), else apps/api/.dev.vars (local setup).
 * - `production`: apps/api/.prod.vars only (docs/deploy.md), so a stray environment variable
 *   can never point a production command somewhere else.
 */
export function readDatabaseUrl(target: "local" | "production" = "local"): string {
  const url = target === "production" ? readFrom(".prod.vars") : readLocal()
  if (!url) {
    throw new Error(
      target === "production"
        ? "Set DATABASE_URL in apps/api/.prod.vars (see docs/deploy.md)."
        : "Set DATABASE_URL or run `pnpm run setup` first.",
    )
  }
  return url
}

function readLocal(): string | undefined {
  return process.env.DATABASE_URL || readFrom(".dev.vars")
}

function readFrom(file: string): string | undefined {
  const path = join(apiRoot, file)
  if (!existsSync(path)) return undefined
  return parseEnv(readFileSync(path, "utf8")).DATABASE_URL
}
