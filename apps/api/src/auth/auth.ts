import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { admin, bearer, openAPI } from "better-auth/plugins"
import type { Config } from "../config"
import type { Database } from "../db/client"
import * as schema from "../db/schema"

export type Auth = ReturnType<typeof createAuth>

const DAY_IN_SECONDS = 60 * 60 * 24

/** Builds the Better Auth instance for one request. Runtime-agnostic: no Cloudflare imports. */
export function createAuth(config: Config, db: Database) {
  return betterAuth({
    // Routes live under /auth on the API, e.g. POST /auth/sign-up/email.
    basePath: "/auth",
    baseURL: config.publicOrigin,
    secret: config.authSecret,
    // Browser origins allowed to send cookie-authenticated requests.
    trustedOrigins: [config.webOrigin],
    database: drizzleAdapter(db, { provider: "pg", schema }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      // Sign the user in right after registration. Email verification is a later, optional phase.
      autoSignIn: true,
    },
    session: {
      expiresIn: 7 * DAY_IN_SECONDS,
      // Extend an active session at most once a day.
      updateAge: DAY_IN_SECONDS,
    },
    rateLimit: {
      // Enabled in every environment. Stored in Postgres because Worker instances share no memory.
      enabled: true,
      storage: "database",
    },
    advanced: {
      database: { generateId: "uuid" },
      // Cloudflare sets this header to the real client address.
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
    },
    plugins: [
      // Accept `Authorization: Bearer <token>` for non-browser clients.
      bearer(),
      // Serve the auth endpoint reference at /auth/reference.
      openAPI(),
      // Admin role for account management (list, ban, remove users).
      admin(),
    ],
  })
}
