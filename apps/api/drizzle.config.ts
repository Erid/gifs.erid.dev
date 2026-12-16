import { existsSync } from "node:fs"
import { defineConfig } from "drizzle-kit"

// Locally, DATABASE_URL lives in .dev.vars (shared with wrangler). CI and deploys set it directly.
if (existsSync(".dev.vars")) {
  process.loadEnvFile(".dev.vars")
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
})
