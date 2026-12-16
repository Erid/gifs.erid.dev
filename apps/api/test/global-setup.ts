import { randomBytes } from "node:crypto"
import { existsSync } from "node:fs"
import { drizzle } from "drizzle-orm/node-postgres"
import { migrate } from "drizzle-orm/node-postgres/migrator"
import pg from "pg"
import type { TestProject } from "vitest/node"

declare module "vitest" {
  export interface ProvidedContext {
    databaseUrl: string
  }
}

/**
 * Creates a uniquely named database on the local Postgres server, migrates it, and drops it
 * after the run. Developer data in the main database is never touched.
 */
export default async function setup(project: TestProject) {
  const serverUrl = readDatabaseUrl()
  const name = `gifshare_test_${randomBytes(4).toString("hex")}`
  const testUrl = withDatabase(serverUrl, name)

  await runOnServer(serverUrl, `create database ${name}`)
  const pool = new pg.Pool({ connectionString: testUrl })
  await migrate(drizzle({ client: pool }), { migrationsFolder: "drizzle" })
  await pool.end()

  project.provide("databaseUrl", testUrl)

  return async () => {
    await runOnServer(serverUrl, `drop database if exists ${name} with (force)`)
  }
}

function readDatabaseUrl(): string {
  if (!process.env.DATABASE_URL && existsSync(".dev.vars")) {
    process.loadEnvFile(".dev.vars")
  }
  const url = process.env.DATABASE_URL
  if (!url) {
    throw new Error("Set DATABASE_URL or run `pnpm run setup` before running tests.")
  }
  return url
}

function withDatabase(url: string, database: string): string {
  const parsed = new URL(url)
  parsed.pathname = `/${database}`
  return parsed.toString()
}

async function runOnServer(url: string, statement: string) {
  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    await client.query(statement)
  } finally {
    await client.end()
  }
}
