import { defineConfig, devices } from "@playwright/test"

// Started by tests/e2e/run.ts, which provides the E2E_* variables. The servers use their own
// ports (API 8788, web 5174), so they never collide with `pnpm dev` (8787, 5173).
const ci = Boolean(process.env.CI)

export default defineConfig({
  testDir: ".",
  outputDir: "test-results",
  // Journeys sign up users, and Better Auth limits sign-ups per address; one at a time keeps
  // them predictable.
  workers: 1,
  retries: ci ? 1 : 0,
  forbidOnly: ci,
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  use: {
    baseURL: "http://localhost:5174",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "pnpm --filter api dev:e2e",
      url: "http://localhost:8788/health",
      cwd: "../..",
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: "pnpm --filter web dev:e2e",
      url: "http://localhost:5174",
      cwd: "../..",
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
})
