import type { Auth } from "../auth/auth"
import type { Config } from "../config"
import type { Database } from "../db/client"
import type { RateLimiters } from "../rate-limit/rate-limiter"
import type { FileStorage } from "../storage/file-storage"

export type AuthUser = {
  id: string
  email: string
  /** As its owner spelled it; null for accounts from before usernames. */
  username: string | null
  /** The username, or the part of the email before the "@". */
  displayName: string
}

/** Per-request values that middleware puts on the Hono context. */
export type AppEnv = {
  Variables: {
    config: Config
    db: Database
    auth: Auth
    storage: FileStorage
    rateLimiters: RateLimiters
    /** Set by `requireUser`; only present on protected routes. */
    user: AuthUser
  }
}
