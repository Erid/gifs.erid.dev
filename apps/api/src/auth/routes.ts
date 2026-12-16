import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi"
import type { AppEnv } from "../http/app-env"
import { errorSchema, validationHook } from "../http/errors"
import { requireUser } from "./require-user"

const userSchema = z
  .object({
    id: z.uuid(),
    email: z.email(),
    username: z.string().nullable().openapi({
      description: "As its owner spelled it; null for accounts from before usernames.",
    }),
    displayName: z.string().openapi({
      description:
        'What to show for the user: the username, or the part of the email before the "@".',
    }),
  })
  .openapi("User")

const meRoute = createRoute({
  method: "get",
  path: "/me",
  summary: "Current user",
  middleware: [requireUser] as const,
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "The signed-in user",
      content: { "application/json": { schema: z.object({ user: userSchema }) } },
    },
    401: {
      description: "Missing or invalid credentials",
      content: { "application/json": { schema: errorSchema } },
    },
  },
})

/** Better Auth's endpoints under /auth/*, plus `GET /me` as the protected-route pattern. */
export const authRoutes = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })
  .openapi(meRoute, (c) => c.json({ user: c.var.user }, 200))
  .on(["GET", "POST"], "/auth/*", (c) => c.var.auth.handler(c.req.raw))
