import type { Context } from "hono"
import { defineMiddleware } from "hono/handler"
import type { RateLimiters } from "./rate-limiter"
import type { AppEnv } from "../http/app-env"
import { errorBody } from "../http/errors"

/** The longest window any adapter uses, so clients never retry too early. */
const RETRY_AFTER_SECONDS = 60

/**
 * Refuses the request with 429 once the named limiter says `keyOf(c)` is over its limit.
 * Place it after `requireUser` when the key is the user.
 */
export function rateLimit(name: keyof RateLimiters, keyOf: (c: Context<AppEnv>) => string) {
  return defineMiddleware<AppEnv>(async (c, next) => {
    const allowed = await c.var.rateLimiters[name].limit(keyOf(c))
    if (!allowed) {
      c.header("Retry-After", String(RETRY_AFTER_SECONDS))
      return c.json(errorBody("RATE_LIMITED", "Too many requests. Try again in a minute."), 429)
    }
    await next()
  })
}
