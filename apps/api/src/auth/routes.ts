import { OpenAPIHono } from "@hono/zod-openapi"
import type { AppEnv } from "../http/app-env"
import { validationHook } from "../http/errors"
import { meRoute } from "./contract"

/** Better Auth's endpoints under /auth/*, plus `GET /me` as the protected-route pattern. */
export const authRoutes = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })
  .openapi(meRoute, (c) => c.json({ user: c.var.user }, 200))
  .on(["GET", "POST"], "/auth/*", (c) => c.var.auth.handler(c.req.raw))
