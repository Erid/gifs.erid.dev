import { swaggerUI } from "@hono/swagger-ui"
import { OpenAPIHono } from "@hono/zod-openapi"
import type { Context } from "hono"
import { cors } from "hono/cors"
import { defineMiddleware } from "hono/handler"
import { type AuthServices, createAuth } from "./auth/auth"
import { authRoutes } from "./auth/routes"
import type { Config } from "./config"
import { createDb } from "./db/client"
import { gifRoutes } from "./features/gifs/routes"
import { healthRoutes } from "./features/health/routes"
import { shareRoutes } from "./features/share/routes"
import type { AppEnv } from "./http/app-env"
import { errorBody, handleError } from "./http/errors"
import { rejectForeignOrigin } from "./http/origin-check"
import type { Mailer } from "./mail/mailer"
import type { RateLimiters } from "./rate-limit/rate-limiter"
import type { FileStorage } from "./storage/file-storage"

/** Everything the app needs from its runtime. Each runtime entry point (worker.ts) builds this. */
export type AppDeps = {
  config: Config
  storage: FileStorage
  rateLimiters: RateLimiters
  mailer: Mailer
}

/** Builds the HTTP API. Plain Hono: runs on Workers, Node and in tests. */
export function createApp(deps: AppDeps) {
  const { config } = deps
  const app = new OpenAPIHono<AppEnv>()

  app.use(
    cors({
      origin: config.webOrigin,
      credentials: true,
      allowHeaders: ["Content-Type", "Authorization"],
      exposeHeaders: ["set-auth-token", "Retry-After"],
    }),
  )
  app.use(rejectForeignOrigin(config.webOrigin))
  app.use(requestScope(deps))
  app.onError(handleError)
  app.notFound((c) => c.json(errorBody("NOT_FOUND", "Not found."), 404))

  app.openAPIRegistry.registerComponent("securitySchemes", "bearerAuth", {
    type: "http",
    scheme: "bearer",
  })
  app.doc31("/openapi.json", {
    openapi: "3.1.0",
    info: {
      title: "Loopshelf API",
      version: "1.0.0",
      description: "Authentication endpoints are documented separately at /auth/reference.",
    },
  })
  app.get("/docs", swaggerUI({ url: "/openapi.json" }))

  return app
    .route("/", healthRoutes)
    .route("/", authRoutes)
    .route("/", gifRoutes)
    .route("/", shareRoutes)
}

/** Opens a database handle and auth instance for each request, and closes the handle afterwards. */
function requestScope({ config, storage, rateLimiters, mailer }: AppDeps) {
  return defineMiddleware<AppEnv>(async (c, next) => {
    const { db, close } = createDb(config.databaseUrl)
    c.set("config", config)
    c.set("db", db)
    c.set("auth", createAuth(config, db, { mailer, waitUntil: backgroundRunner(c) }))
    c.set("storage", storage)
    c.set("rateLimiters", rateLimiters)
    try {
      await next()
    } finally {
      await close()
    }
  })
}

/**
 * Workers keep a request alive for `waitUntil` work. Outside Workers (tests, Node) there is no
 * execution context and the promise simply runs on; callers handle its errors.
 */
function backgroundRunner(c: Context<AppEnv>): AuthServices["waitUntil"] {
  try {
    const executionCtx = c.executionCtx
    return (promise) => executionCtx.waitUntil(promise)
  } catch {
    return () => {}
  }
}
