/**
 * Decides whether one more request for `key` may proceed. Adapters live next to this file; the
 * runtime entry point (worker.ts) picks one per limit.
 */
export type RateLimiter = {
  /** Counts the request and returns `false` once `key` is over its limit for this window. */
  limit(key: string): Promise<boolean>
}

/** Every limit the app applies, by name. Routes refer to them through `rateLimit(name, ...)`. */
export type RateLimiters = {
  /** Uploads per signed-in user. */
  uploads: RateLimiter
  /** Anonymous share-link requests per client IP. */
  publicLinks: RateLimiter
}
