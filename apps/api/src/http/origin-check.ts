import { defineMiddleware } from "hono/handler"
import { AppError } from "./errors"

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"])

/**
 * Blocks state-changing requests sent by other websites. Browsers always send `Origin` on
 * cross-origin POSTs, and a multipart upload is a "simple" request that CORS does not preflight.
 * Non-browser clients (bearer tokens) send no `Origin` and pass. Better Auth checks `/auth/*` itself.
 */
export function rejectForeignOrigin(allowedOrigin: string) {
  return defineMiddleware(async (c, next) => {
    const origin = c.req.header("origin")
    if (!SAFE_METHODS.has(c.req.method) && origin && origin !== allowedOrigin) {
      throw new AppError(403, "FORBIDDEN_ORIGIN", "This origin is not allowed.")
    }
    await next()
  })
}
