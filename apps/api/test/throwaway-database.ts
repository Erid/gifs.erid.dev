import { randomBytes } from "node:crypto"
import { join } from "node:path"
import { drizzle } from "drizzle-orm/node-postgres"
import { migrate } from "drizzle-orm/node-postgres/migrator"
import pg from "pg"
import { readDatabaseUrl } from "../scripts/database-url.ts"

/**
 * Creates a uniquely named, migrated database on the developer's Postgres server, for one test
 * run. `drop()` removes it again. The developer's own database is never touched.
 */
export async function createThrowawayDatabase(prefix: string) {
  const serverUrl = readDatabaseUrl()
  const name = `${prefix}_${randomBytes(4).toString("hex")}`
  const url = withDatabase(serverUrl, name)

  await runOnServer(serverUrl, `create database ${name}`)
  const pool = new pg.Pool({ connectionString: url })
  try {
    await migrate(drizzle({ client: pool }), { migrationsFolder: join(apiRoot, "drizzle") })
  } finally {
    await pool.end()
  }

  return {
    url,
    drop: () => runOnServer(serverUrl, `drop database if exists ${name} with (force)`),
  }
}

const apiRoot = join(import.meta.dirname, "..")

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
