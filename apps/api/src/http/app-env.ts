import type { Auth } from "../auth/auth"
import type { Database } from "../db/client"
import type { FileStorage } from "../storage/file-storage"

export type AuthUser = { id: string; email: string }

/** Per-request values that middleware puts on the Hono context. */
export type AppEnv = {
  Variables: {
    db: Database
    auth: Auth
    storage: FileStorage
    /** Set by `requireUser`; only present on protected routes. */
    user: AuthUser
  }
}
