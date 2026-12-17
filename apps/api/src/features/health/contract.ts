import { createRoute, z } from "@hono/zod-openapi"
import { errorResponse } from "../../http/errors"

// What the readiness check returns. The handler lives in routes.ts.

export const healthRoute = createRoute({
  method: "get",
  path: "/health",
  summary: "Readiness check",
  responses: {
    200: {
      description: "The API and database are ready",
      content: { "application/json": { schema: z.object({ status: z.literal("ok") }) } },
    },
    503: errorResponse("The database is unavailable"),
  },
})
