import { createApp } from "./app"
import { parseConfig } from "./config"

// Cloudflare Workers entry point: the only place that reads Cloudflare's `env`.
// The app is built once per isolate; per-request resources are created inside it.
let app: ReturnType<typeof createApp> | undefined

export default {
  fetch(request, env, ctx) {
    app ??= createApp({ config: parseConfig(env) })
    return app.fetch(request, env, ctx)
  },
} satisfies ExportedHandler<Env>
