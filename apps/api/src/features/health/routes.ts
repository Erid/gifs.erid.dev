import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi"
import { sql } from "drizzle-orm"
import type { AppEnv } from "../../http/app-env"
import { errorBody, errorSchema } from "../../http/errors"

const DATABASE_TIMEOUT_MS = 2000

const healthRoute = createRoute({
  method: "get",
  path: "/health",
  summary: "Readiness check",
  responses: {
    200: {
      description: "The API and database are ready",
      content: { "application/json": { schema: z.object({ status: z.literal("ok") }) } },
    },
    503: {
      description: "The database is unavailable",
      content: { "application/json": { schema: errorSchema } },
    },
  },
})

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
