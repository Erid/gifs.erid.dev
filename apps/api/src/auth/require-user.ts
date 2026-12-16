import { defineMiddleware } from "hono/handler"
import type { AppEnv } from "../http/app-env"
import { AppError } from "../http/errors"
import { displayNameOf, usernameOf } from "./display-name"

/** Rejects requests without a valid session cookie or bearer token, and exposes `c.var.user`. */
export const requireUser = defineMiddleware<AppEnv>(async (c, next) => {
  const session = await c.var.auth.api.getSession({ headers: c.req.raw.headers })
  if (!session) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.")
  }
  const { id, email } = session.user
  c.set("user", {
    id,
    email,
    username: usernameOf(session.user),
    displayName: displayNameOf(session.user),
  })
  await next()
})
