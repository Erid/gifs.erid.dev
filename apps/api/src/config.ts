import { z } from "zod"

export type Config = {
  databaseUrl: string
  authSecret: string
  /** The web app: the browser origin allowed to call the API with cookies, and share links. */
  webOrigin: string
  /** Public base URL of this API, used for auth callbacks and shared images. */
  publicOrigin: string
  /** Sender of account emails, such as `GIF Share <no-reply@mail.example.com>`. */
  mailFrom: string
}

const envSchema = z.object({
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32, "Use at least 32 characters."),
  WEB_ORIGIN: z.url(),
  PUBLIC_ORIGIN: z.url(),
  MAIL_FROM: z.string().min(3),
})

/** Validates runtime variables once, so a misconfiguration fails with a clear message. */
export function parseConfig(env: unknown): Config {
  const result = envSchema.safeParse(env)
  if (!result.success) {
    throw new Error(`Invalid configuration:\n${z.prettifyError(result.error)}`)
  }
  return {
    databaseUrl: result.data.DATABASE_URL,
    authSecret: result.data.BETTER_AUTH_SECRET,
    webOrigin: result.data.WEB_ORIGIN,
    publicOrigin: result.data.PUBLIC_ORIGIN,
    mailFrom: result.data.MAIL_FROM,
  }
}
