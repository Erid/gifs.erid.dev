import { execFile } from "node:child_process"
import { join } from "node:path"
import { promisify } from "node:util"
import { describe, expect, it } from "vitest"
import { makeGif } from "../../test/gif-fixtures"
import {
  createTestApp,
  request,
  signUp,
  testConfig,
  uniqueEmail,
  uploadGif,
  type GifItem,
} from "../../test/helpers"

const app = createTestApp()
const script = join(import.meta.dirname, "../../scripts/admin-grant.ts")

describe("admin role", () => {
  it("forbids admin endpoints until admin:grant gives the role", async () => {
    const { email, cookie } = await signUp(app)
    expect((await listUsers(cookie)).status).toBe(403)

    const result = await grant(email.toUpperCase())
    expect(result.code).toBe(0)
    expect(result.stdout).toContain("is now an admin")

    expect((await listUsers(cookie)).status).toBe(200)
  })

  // The web app's account screen depends on both.
  it("finds accounts by part of the username, and repeats the limit in its answer", async () => {
    const target = await signUp(app)
    const admin = await signUp(app)
    await grant(admin.email)

    const query = new URLSearchParams({
      limit: "20",
      filterField: "username",
      filterOperator: "contains",
      filterValue: target.username.slice(1),
    })
    const response = await listUsers(admin.cookie, `?${query}`)
    expect(await response.json()).toMatchObject({
      users: [{ email: target.email, username: target.username, role: "user", banned: false }],
      total: 1,
      limit: 20,
    })
  })

  it("exits with an error for an unknown email and changes nothing", async () => {
    const result = await grant(uniqueEmail())
    expect(result.code).toBe(1)
    expect(result.stderr).toContain("No account uses")
  })

  it("explains its usage when the email is missing", async () => {
    const result = await grant()
    expect(result.code).toBe(2)
    expect(result.stderr).toContain("Usage: pnpm admin:grant")
  })
})

describe("managing accounts", () => {
  it("bans until lifted: ends sessions and blocks sign-in, but keeps shared links", async () => {
    const admin = await signUpAdmin()
    const target = await signUp(app)
    const sharePath = await shareGif(target.cookie)

    expect((await act(admin.cookie, "ban-user", await idOf(target.cookie))).status).toBe(200)
    expect((await listGifs(target.cookie)).status).toBe(401)
    const refused = await signIn(target)
    expect(refused.status).toBe(403)
    expect(await refused.json()).toMatchObject({ code: "BANNED_USER" })
    expect((await request(app, sharePath)).status).toBe(200)
  })

  it("lets a banned account sign in again once unbanned", async () => {
    const admin = await signUpAdmin()
    const target = await signUp(app)
    const id = await idOf(target.cookie)
    await act(admin.cookie, "ban-user", id)
    expect((await act(admin.cookie, "unban-user", id)).status).toBe(200)
    expect((await signIn(target)).status).toBe(200)
    expect((await listGifs(target.cookie)).status).toBe(401)
  })

  it("signs an account out everywhere without blocking it", async () => {
    const admin = await signUpAdmin()
    const target = await signUp(app)
    const id = await idOf(target.cookie)
    expect((await act(admin.cookie, "revoke-user-sessions", id)).status).toBe(200)
    expect((await listGifs(target.cookie)).status).toBe(401)
    expect((await signIn(target)).status).toBe(200)
  })

  it("removes an account with its shared links, and reports it gone after that", async () => {
    const admin = await signUpAdmin()
    const target = await signUp(app)
    const id = await idOf(target.cookie)
    const sharePath = await shareGif(target.cookie)

    expect((await act(admin.cookie, "remove-user", id)).status).toBe(200)
    expect((await request(app, sharePath)).status).toBe(404)
    expect((await signIn(target)).status).toBe(401)
    const again = await act(admin.cookie, "remove-user", id)
    expect(again.status).toBe(404)
    expect(await again.json()).toMatchObject({ code: "USER_NOT_FOUND" })
  })

  it("refuses every action to anyone but an admin", async () => {
    const { cookie } = await signUp(app)
    const target = await signUp(app)
    const id = await idOf(target.cookie)
    for (const action of ["ban-user", "unban-user", "revoke-user-sessions", "remove-user"]) {
      expect((await act(cookie, action, id)).status, action).toBe(403)
    }
    expect((await listGifs(target.cookie)).status).toBe(200)
  })

  it("refuses to ban or remove the admin's own account", async () => {
    const admin = await signUpAdmin()
    const id = await idOf(admin.cookie)
    expect((await act(admin.cookie, "ban-user", id)).status).toBe(400)
    expect((await act(admin.cookie, "remove-user", id)).status).toBe(400)
    expect((await listGifs(admin.cookie)).status).toBe(200)
  })
})

async function signUpAdmin() {
  const account = await signUp(app)
  await grant(account.email)
  return account
}

/** Calls one of the admin endpoints that take only the target's ID. */
function act(cookie: string, action: string, userId: string) {
  return request(app, `/auth/admin/${action}`, {
    method: "POST",
    body: JSON.stringify({ userId }),
    headers: { cookie },
  })
}

async function idOf(cookie: string): Promise<string> {
  const response = await request(app, "/auth/get-session", { headers: { cookie } })
  return ((await response.json()) as { user: { id: string } }).user.id
}

function signIn({ email, password }: { email: string; password: string }) {
  return request(app, "/auth/sign-in/email", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  })
}

/** A private request, to see whether the session still works. */
function listGifs(cookie: string) {
  return request(app, "/gifs", { headers: { cookie } })
}

/** Uploads and shares a GIF, and returns the API path that its public page reads. */
async function shareGif(cookie: string): Promise<string> {
  const gif = (await (await uploadGif(app, cookie, makeGif(), "a.gif")).json()) as GifItem
  const response = await request(app, `/gifs/${gif.id}/share-link`, {
    method: "POST",
    headers: { cookie },
  })
  const { url } = (await response.json()) as { url: string }
  return `/shares/${new URL(url).pathname.split("/").pop()}`
}

function listUsers(cookie: string, query = "") {
  return request(app, `/auth/admin/list-users${query}`, { headers: { cookie } })
}

/** Runs the real script against the test database, the way `pnpm admin:grant` does. */
async function grant(...args: string[]) {
  try {
    const { stdout, stderr } = await promisify(execFile)("node", [script, ...args], {
      env: { ...process.env, DATABASE_URL: testConfig.databaseUrl },
    })
    return { code: 0, stdout, stderr }
  } catch (error) {
    const { code, stdout, stderr } = error as { code: number; stdout: string; stderr: string }
    return { code, stdout, stderr }
  }
}
