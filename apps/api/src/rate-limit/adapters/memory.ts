import type { RateLimiter } from "../rate-limiter"

/** `RateLimiter` for tests: allows `limit` requests per key and never resets. */
export function createMemoryRateLimiter({ limit }: { limit: number }): RateLimiter {
  const counts = new Map<string, number>()
  return {
    async limit(key) {
      const count = (counts.get(key) ?? 0) + 1
      counts.set(key, count)
      return count <= limit
    },
  }
}
