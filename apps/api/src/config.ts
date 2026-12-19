import { z } from "zod"

/** Runtime variables, checked and renamed into the shape the app reads. */
const configSchema = z
  .object({
    DATABASE_URL: z.url(),
    BETTER_AUTH_SECRET: z.string().min(32, "Use at least 32 characters."),
    WEB_ORIGIN: z.url(),
    PUBLIC_ORIGIN: z.url(),
    MAIL_FROM: z.string().min(3),
  })
  .transform((env) => ({
    databaseUrl: env.DATABASE_URL,
    authSecret: env.BETTER_AUTH_SECRET,
    /** The web app: the browser origin allowed to call the API with cookies, and share links. */
    webOrigin: env.WEB_ORIGIN,
    /** Public base URL of this API, used for auth callbacks and shared images. */
    publicOrigin: env.PUBLIC_ORIGIN,
    /** Sender of account emails, such as `Loopshelf <no-reply@mail.example.com>`. */
    mailFrom: env.MAIL_FROM,
  }))

export type Config = z.output<typeof configSchema>

/** Validates runtime variables once, so a misconfiguration fails with a clear message. */
export function parseConfig(env: unknown): Config {
  const result = configSchema.safeParse(env)
  if (!result.success) {
    throw new Error(`Invalid configuration:\n${z.prettifyError(result.error)}`)
  }
  return result.data
}
