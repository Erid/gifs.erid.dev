import type { RateLimiter } from "../rate-limiter"

/**
 * `RateLimiter` backed by a Cloudflare rate-limiting binding. Limits are set in wrangler.jsonc.
 * Counts are kept per Cloudflare location and agree only eventually: fine for abuse protection,
 * too loose for exact quotas.
 */
export function createCloudflareRateLimiter(binding: RateLimit): RateLimiter {
  return {
    async limit(key) {
      const { success } = await binding.limit({ key })
      return success
    },
  }
}
