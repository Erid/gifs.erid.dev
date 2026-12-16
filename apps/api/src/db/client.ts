import { drizzle } from "drizzle-orm/node-postgres"
import pg from "pg"
import * as schema from "./schema"

export type Database = ReturnType<typeof createDb>["db"]

/**
 * Opens a database handle for one request. Workers cannot share connections
 * across requests, so callers must `close()` when the request ends.
 */
export function createDb(databaseUrl: string) {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 1 })
  return {
    db: drizzle({ client: pool, schema }),
    close: () => pool.end(),
  }
}
