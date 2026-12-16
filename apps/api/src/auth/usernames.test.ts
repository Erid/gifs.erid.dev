import pg from "pg"
import { describe, expect, it } from "vitest"
import {
  createTestApp,
  request,
  signUp,
  testConfig,
  uniqueEmail,
  uniqueUsername as uniqueName,
} from "../../test/helpers"

const app = createTestApp()

describe("usernames", () => {
  it("keeps the spelling for display and stores a lowercase username", async () => {
    const name = `Erid.${uniqueName()}`
    const { cookie } = await signUpWithUsername(name)

    expect(await sessionUser(cookie)).toMatchObject({
      username: name.toLowerCase(),
      displayUsername: name,
    })
  })

  it("rejects a username taken in any case", async () => {
    const name = uniqueName()
    expect((await signUpWithUsername(name)).response.status).toBe(200)

    const { response } = await signUpWithUsername(name.toUpperCase())
    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ code: "USERNAME_IS_ALREADY_TAKEN" })
  })

  it.each([
    ["ab", "USERNAME_TOO_SHORT"],
    ["a".repeat(31), "USERNAME_TOO_LONG"],
    ["has space", "INVALID_USERNAME"],
    ["émile", "INVALID_USERNAME"],
  ])("rejects %j with %s", async (name, code) => {
    const { response } = await signUpWithUsername(name)
    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ code })
  })

  it("says whether a username is free", async () => {
    const name = uniqueName()
    expect(await available(name)).toBe(true)
    await signUpWithUsername(name)
    expect(await available(name.toUpperCase())).toBe(false)
  })

  it("lets the user change their username, but not to someone else's", async () => {
    const taken = uniqueName()
    await signUpWithUsername(taken)
    const { cookie } = await signUpWithUsername(uniqueName())

    const clash = await updateUsername(cookie, taken)
    expect(clash.status).toBe(400)

    const renamed = `New_${uniqueName()}`
    expect((await updateUsername(cookie, renamed)).status).toBe(200)
    expect(await sessionUser(cookie)).toMatchObject({
      username: renamed.toLowerCase(),
      displayUsername: renamed,
    })
  })

  it("requires a username for new accounts", async () => {
    const response = await request(app, "/auth/sign-up/email", {
      method: "POST",
      body: JSON.stringify({ email: uniqueEmail(), password: "correct-horse-1", name: "" }),
    })
    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ code: "USERNAME_REQUIRED" })
  })

  it("leaves accounts from before usernames working", async () => {
    const { email, cookie } = await signUp(app)
    await clearUsername(email)
    expect(await sessionUser(cookie)).toMatchObject({ username: null, displayUsername: null })
    const me = await request(app, "/me", { headers: { cookie } })
    expect(await me.json()).toMatchObject({
      user: { username: null, displayName: email.split("@")[0] },
    })

    const renamed = uniqueName()
    expect((await updateUsername(cookie, renamed)).status).toBe(200)
    expect(await sessionUser(cookie)).toMatchObject({ username: renamed.toLowerCase() })
  })

  it("keeps signing in email-only", async () => {
    const name = uniqueName()
    const { password } = await signUpWithUsername(name)
    const response = await request(app, "/auth/sign-in/username", {
      method: "POST",
      body: JSON.stringify({ username: name, password }),
    })
    expect(response.status).toBe(404)
  })
})

async function signUpWithUsername(username: string) {
  const email = uniqueEmail()
  const password = "correct-horse-1"
  const response = await request(app, "/auth/sign-up/email", {
    method: "POST",
    body: JSON.stringify({ email, password, name: "", username }),
  })
  const cookie = response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ")
  return { response, email, password, cookie }
}

async function sessionUser(cookie: string) {
  const response = await request(app, "/auth/get-session", { headers: { cookie } })
  return ((await response.json()) as { user: Record<string, unknown> }).user
}

async function available(username: string): Promise<boolean> {
  const response = await request(app, "/auth/is-username-available", {
    method: "POST",
    body: JSON.stringify({ username }),
  })
  return ((await response.json()) as { available: boolean }).available
}

function updateUsername(cookie: string, username: string) {
  return request(app, "/auth/update-user", {
    method: "POST",
    headers: { cookie },
    body: JSON.stringify({ username }),
  })
}

/** Turns an account into one created before usernames existed. */
async function clearUsername(email: string) {
  const client = new pg.Client({ connectionString: testConfig.databaseUrl })
  await client.connect()
  try {
    await client.query(
      `update "user" set username = null, display_username = null where email = $1`,
      [email],
    )
  } finally {
    await client.end()
  }
}
