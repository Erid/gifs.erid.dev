// Runs the Playwright journeys against isolated data: a throwaway database and a temporary
// storage directory, both removed afterwards. Traces and the report are kept for failed runs.
// Usage: pnpm e2e [playwright args], for example `pnpm e2e --grep @smoke`.
import { spawn } from "node:child_process"
import { randomBytes } from "node:crypto"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createThrowawayDatabase } from "../../apps/api/test/throwaway-database.ts"

const repoRoot = join(import.meta.dirname, "../..")

// Ctrl+C reaches Playwright too; stay alive until it exits so cleanup still runs.
process.on("SIGINT", () => {})

const exitCode = await runWithIsolatedData(process.argv.slice(2))

if (exitCode !== 0) {
  console.error(
    "\nE2E failed. Traces, screenshots and videos: tests/e2e/test-results/\n" +
      "Report: pnpm exec playwright show-report tests/e2e/playwright-report",
  )
}
process.exit(exitCode)

/** Creates the throwaway database and storage folder, runs Playwright, and always removes both. */
async function runWithIsolatedData(args: string[]): Promise<number> {
  const database = await createThrowawayDatabase("gifshare_e2e")
  const storageDir = await mkdtemp(join(tmpdir(), "gifshare-e2e-storage-"))
  try {
    return await runPlaywright(args, {
      E2E_DATABASE_URL: database.url,
      E2E_AUTH_SECRET: randomBytes(32).toString("base64url"),
      E2E_STORAGE_DIR: storageDir,
      // The Compose inbox locally; CI points MAILPIT_URL at its service.
      E2E_MAILPIT_URL: process.env.MAILPIT_URL ?? "http://127.0.0.1:8025",
    })
  } finally {
    await database.drop()
    await rm(storageDir, { recursive: true, force: true })
  }
}

function runPlaywright(args: string[], env: Record<string, string>): Promise<number> {
  const child = spawn(
    "pnpm",
    ["exec", "playwright", "test", "--config", "tests/e2e/playwright.config.ts", ...args],
    { cwd: repoRoot, stdio: "inherit", env: { ...process.env, ...env } },
  )
  return new Promise((resolve) => child.on("exit", (code) => resolve(code ?? 1)))
}
