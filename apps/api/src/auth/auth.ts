import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { APIError, createAuthMiddleware } from "better-auth/api"
import { admin, bearer, openAPI, username } from "better-auth/plugins"
import type { Config } from "../config"
import type { Database } from "../db/client"
import * as schema from "../db/schema"
import type { Mailer, MailMessage } from "../mail/mailer"
import { resetPasswordEmail, verifyEmailEmail } from "../mail/templates"

export type Auth = ReturnType<typeof createAuth>

/** Runtime services auth needs beyond the database. */
export type AuthServices = {
  mailer: Mailer
  /** Keeps work running after the response is sent (`ctx.waitUntil` on Workers). */
  waitUntil: (promise: Promise<unknown>) => void
}

const DAY_IN_SECONDS = 60 * 60 * 24

/** Builds the Better Auth instance for one request. Runtime-agnostic: no Cloudflare imports. */
export function createAuth(config: Config, db: Database, { mailer, waitUntil }: AuthServices) {
  // Mail goes out after the response, so response times don't reveal whether an account exists.
  // A failure is logged by status only: messages carry sign-in tokens.
  function sendInBackground(message: MailMessage) {
    waitUntil(
      mailer.send(message).catch((error: unknown) => {
        console.error("Account email not sent:", error instanceof Error ? error.message : error)
      }),
    )
  }

  return betterAuth({
    // Routes live under /auth on the API, e.g. POST /auth/sign-up/email.
    basePath: "/auth",
    baseURL: config.publicOrigin,
    secret: config.authSecret,
    // Browser origins allowed to send cookie-authenticated requests.
    trustedOrigins: [config.webOrigin],
    database: drizzleAdapter(db, { provider: "pg", schema }),
    // Usernames are for display; signing in stays email-only (see the username plugin below).
    disabledPaths: ["/sign-in/username"],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      // Sign the user in right after registration. Verification is soft: it never blocks.
      autoSignIn: true,
      // The link opens the web app, which posts the token with the new password.
      sendResetPassword: async ({ user, token }) => {
        const url = new URL("/reset-password", config.webOrigin)
        url.searchParams.set("token", token)
        sendInBackground(resetPasswordEmail(user.email, url.href))
      },
      // Someone who had the old password may still be signed in elsewhere.
      revokeSessionsOnPasswordReset: true,
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      // The link verifies on the API, then returns to the library, which shows a confirmation.
      // Built here rather than taken from the request, so clients can't choose the destination.
      sendVerificationEmail: async ({ user, token }) => {
        const url = new URL("/auth/verify-email", config.publicOrigin)
        url.searchParams.set("token", token)
        url.searchParams.set("callbackURL", new URL("/?verified=1", config.webOrigin).href)
        sendInBackground(verifyEmailEmail(user.email, url.href))
      },
    },
    user: {
      // GIF rows cascade with the user; their stored files go in the hourly orphan sweep.
      deleteUser: { enabled: true },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        // Better Auth would otherwise accept a recent session instead of the password.
        if (ctx.path === "/delete-user" && !ctx.body?.password) {
          throw new APIError("BAD_REQUEST", {
            code: "PASSWORD_REQUIRED",
            message: "Enter your password to delete your account.",
          })
        }
        // New accounts choose a username; the plugin alone would make it optional.
        if (ctx.path === "/sign-up/email" && !ctx.body?.username) {
          throw new APIError("BAD_REQUEST", {
            code: "USERNAME_REQUIRED",
            message: "Choose a username.",
          })
        }
        // The plugin sets the display spelling only at sign-up; keep it in step on a rename.
        if (ctx.path === "/update-user" && ctx.body?.username && !ctx.body.displayUsername) {
          return { context: { body: { ...ctx.body, displayUsername: ctx.body.username } } }
        }
      }),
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
      // Each of these sends an email, so allow only a few per address.
      customRules: {
        "/request-password-reset": { window: 60, max: 3 },
        "/send-verification-email": { window: 60, max: 3 },
      },
    },
    advanced: {
      database: { generateId: "uuid" },
      // Cloudflare sets this header to the real client address.
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
      // Better Auth's own deferred work, such as timing-attack padding, runs after the response.
      backgroundTasks: { handler: waitUntil },
    },
    plugins: [
      // Accept `Authorization: Bearer <token>` for non-browser clients.
      bearer(),
      // Serve the auth endpoint reference at /auth/reference.
      openAPI(),
      // Admin role for account management (list, ban, remove users).
      admin(),
      // Unique, case-insensitive usernames shown instead of the email: 3–30 letters, digits, `_`
      // or `.`. `username` is stored lowercase; `displayUsername` keeps the spelling as typed.
      // Accounts created before usernames have neither; the web app falls back to the email.
      username(),
    ],
  })
}
