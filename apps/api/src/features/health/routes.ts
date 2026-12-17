import { OpenAPIHono } from "@hono/zod-openapi"
import { sql } from "drizzle-orm"
import type { AppEnv } from "../../http/app-env"
import { errorBody } from "../../http/errors"
import { healthRoute } from "./contract"

const DATABASE_TIMEOUT_MS = 2000

export const healthRoutes = new OpenAPIHono<AppEnv>().openapi(healthRoute, async (c) => {
  try {
    await withTimeout(c.var.db.execute(sql`select 1`), DATABASE_TIMEOUT_MS)
    return c.json({ status: "ok" as const }, 200)
  } catch {
    return c.json(errorBody("SERVICE_UNAVAILABLE", "The database is unavailable."), 503)
  }
})

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Timed out")), ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}
