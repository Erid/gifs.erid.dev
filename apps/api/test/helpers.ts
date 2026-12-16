import { randomBytes, randomUUID } from "node:crypto"
import { inject } from "vitest"
import { createApp } from "../src/app"
import type { Config } from "../src/config"
import type { Mailer } from "../src/mail/mailer"
import { createMemoryMailer } from "../src/mail/memory-mailer"
import { createMemoryRateLimiter } from "../src/rate-limit/memory-rate-limiter"
import type { RateLimiters } from "../src/rate-limit/rate-limiter"
import type { FileStorage } from "../src/storage/file-storage"
import { createMemoryStorage } from "../src/storage/memory-storage"

export const testConfig: Config = {
  databaseUrl: inject("databaseUrl"),
  authSecret: "test-secret-that-is-at-least-32-characters-long",
  webOrigin: "http://localhost:5173",
  publicOrigin: "http://localhost:8787",
  mailFrom: "GIF Share <no-reply@gif-share.test>",
}

/** Limits high enough that only tests about rate limiting ever reach them. */
const generousLimits = () => ({
  uploads: createMemoryRateLimiter({ limit: 1000 }),
  publicLinks: createMemoryRateLimiter({ limit: 1000 }),
})

export function createTestApp(
  storage: FileStorage = createMemoryStorage(),
  rateLimiters: Partial<RateLimiters> = {},
  mailer: Mailer = createMemoryMailer(),
) {
  return createApp({
    config: testConfig,
    storage,
    rateLimiters: { ...generousLimits(), ...rateLimiters },
    mailer,
  })
}

type TestApp = ReturnType<typeof createTestApp>

export type GifItem = {
  id: string
  name: string
  tags: string[]
  sizeBytes: number
  createdAt: string
  isShared: boolean
}

/** A unique address per call, so tests never collide on the unique email constraint. */
export function uniqueEmail(): string {
  return `user-${randomUUID()}@example.com`
}

/** Letters and digits only, unique per call, within the 30-character limit. */
export function uniqueUsername(): string {
  return `u${randomBytes(6).toString("hex")}`
}

/**
 * Calls the app like a browser on the web origin would. Each call gets its own client address
 * unless one is given, so auth rate limits only apply where a test opts in.
 */
export function request(app: TestApp, path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers)
  if (!headers.has("origin")) headers.set("origin", testConfig.webOrigin)
  if (!headers.has("cf-connecting-ip")) headers.set("cf-connecting-ip", randomIp())
  if (typeof init.body === "string") headers.set("content-type", "application/json")
  return app.request(path, { ...init, headers })
}

export async function signUp(
  app: TestApp,
  email = uniqueEmail(),
  password = "correct-horse-1",
  username = uniqueUsername(),
) {
  const response = await request(app, "/auth/sign-up/email", {
    method: "POST",
    body: JSON.stringify({ email, password, name: "", username }),
  })
  return {
    response,
    email,
    password,
    username,
    cookie: sessionCookie(response),
    token: response.headers.get("set-auth-token"),
  }
}

/** Uploads one GIF as multipart, the way the web app does. */
export function uploadGif(
  app: TestApp,
  cookie: string,
  bytes: Uint8Array,
  filename: string,
  headers: Record<string, string> = {},
) {
  const form = new FormData()
  form.append("file", new File([bytes], filename, { type: "image/gif" }))
  return request(app, "/gifs", { method: "POST", body: form, headers: { cookie, ...headers } })
}

function randomIp(): string {
  const octet = () => Math.floor(Math.random() * 254) + 1
  return `10.${octet()}.${octet()}.${octet()}`
}

function sessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ")
}
