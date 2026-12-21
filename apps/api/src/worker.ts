import { createApp } from "./app"
import { type Config, parseConfig } from "./config"
import { createDb } from "./db/client"
import { createMailpitMailer } from "./mail/adapters/mailpit"
import { createResendMailer } from "./mail/adapters/resend"
import { createGifRepository } from "./features/gifs/lib/repository"
import { sweepOrphanedObjects } from "./features/gifs/lib/sweep"
import { createCloudflareRateLimiter } from "./rate-limit/adapters/cloudflare"
import { createR2Storage } from "./storage/adapters/r2"

// Cloudflare Workers entry point: the only place that reads Cloudflare's `env`.
// The app is built once per isolate; per-request resources are created inside it.
let app: ReturnType<typeof buildApp> | undefined

export default {
  fetch(request, env, ctx) {
    app ??= buildApp(env)
    return app.fetch(request, env, ctx)
  },

  // Cron Trigger from wrangler.jsonc: remove stored GIFs that no row refers to.
  scheduled(controller, env, ctx) {
    ctx.waitUntil(runSweep(env, new Date(controller.scheduledTime)))
  },
} satisfies ExportedHandler<Env>

function buildApp(env: Env) {
  const config = readConfig(env)
  return createApp({
    config,
    storage: createR2Storage(env.GIFS),
    rateLimiters: {
      uploads: createCloudflareRateLimiter(env.UPLOAD_LIMITER),
      publicLinks: createCloudflareRateLimiter(env.PUBLIC_LINK_LIMITER),
    },
    mailer: createMailer(env, config.mailFrom),
  })
}

/**
 * Production reaches Neon through the Hyperdrive binding (wrangler.jsonc, env.production).
 * Locally there is no binding, and DATABASE_URL comes from .dev.vars.
 */
function readConfig(env: Env): Config {
  return parseConfig({ ...env, DATABASE_URL: env.HYPERDRIVE?.connectionString ?? env.DATABASE_URL })
}

/**
 * Production sends through Resend (the RESEND_API_KEY secret, required by env.production in
 * wrangler.jsonc). Everywhere else MAILPIT_URL points at the local Mailpit inbox.
 */
function createMailer(env: Env, from: string) {
  if (env.RESEND_API_KEY) return createResendMailer({ apiKey: env.RESEND_API_KEY, from })
  if (env.MAILPIT_URL) return createMailpitMailer({ url: env.MAILPIT_URL, from })
  throw new Error("Invalid configuration: set RESEND_API_KEY or MAILPIT_URL to send email.")
}

async function runSweep(env: Env, now: Date) {
  const { db, close } = createDb(readConfig(env).databaseUrl)
  try {
    const result = await sweepOrphanedObjects({
      repository: createGifRepository(db),
      storage: createR2Storage(env.GIFS),
      now,
    })
    console.log("Orphan sweep finished", result)
  } finally {
    await close()
  }
}
