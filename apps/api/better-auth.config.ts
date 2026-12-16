// Used only by the Better Auth CLI (`pnpm --filter api auth:schema`) to generate
// src/db/auth-schema.ts. The app builds its auth instance in src/auth/auth.ts.
import { createAuth } from "./src/auth/auth"
import { createDb } from "./src/db/client"

const placeholderUrl = "postgres://unused:unused@127.0.0.1:5432/unused"

export const auth = createAuth(
  {
    databaseUrl: placeholderUrl,
    authSecret: "placeholder-secret-used-only-for-schema-generation",
    webOrigin: "http://localhost:5173",
    publicOrigin: "http://localhost:8787",
    mailFrom: "unused@example.test",
  },
  createDb(placeholderUrl).db,
  { mailer: { send: async () => {} }, waitUntil: () => {} },
)
