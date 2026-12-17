import { createRoute, z } from "@hono/zod-openapi"
import { errorResponse } from "../http/errors"
import { requireUser } from "./require-user"

// What `GET /me` returns. Better Auth documents its own routes at /auth/reference.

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

/** The signed-in user, as `requireUser` puts it on `c.var.user` and `GET /me` returns it. */
export type AuthUser = z.infer<typeof userSchema>

export const meRoute = createRoute({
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
    401: errorResponse("Missing or invalid credentials"),
  },
})
