import { randomUUID } from "node:crypto"
import { inject } from "vitest"
import { createApp } from "../src/app"
import type { Config } from "../src/config"
import type { FileStorage } from "../src/storage/file-storage"
import { createMemoryStorage } from "../src/storage/memory-storage"

export const testConfig: Config = {
  databaseUrl: inject("databaseUrl"),
  authSecret: "test-secret-that-is-at-least-32-characters-long",
  webOrigin: "http://localhost:5173",
  publicOrigin: "http://localhost:8787",
}

export function createTestApp(storage: FileStorage = createMemoryStorage()) {
  return createApp({ config: testConfig, storage })
}

type TestApp = ReturnType<typeof createTestApp>

/** A unique address per call, so tests never collide on the unique email constraint. */
export function uniqueEmail(): string {
  return `user-${randomUUID()}@example.com`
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

export async function signUp(app: TestApp, email = uniqueEmail(), password = "correct-horse-1") {
  const response = await request(app, "/auth/sign-up/email", {
    method: "POST",
    body: JSON.stringify({ email, password, name: "" }),
  })
  return {
    response,
    email,
    password,
    cookie: sessionCookie(response),
    token: response.headers.get("set-auth-token"),
  }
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
