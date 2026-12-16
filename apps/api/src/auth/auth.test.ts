import { describe, expect, it } from "vitest"
import { createTestApp, request, signUp, uniqueEmail } from "../../test/helpers"

const app = createTestApp()

describe("authentication", () => {
  it("signs up, reads /me with a cookie, signs out, then rejects the old cookie", async () => {
    const { response, email, cookie } = await signUp(app)
    expect(response.status).toBe(200)

    const me = await request(app, "/me", { headers: { cookie } })
    expect(me.status).toBe(200)
    expect(await me.json()).toEqual({ user: { id: expect.any(String), email } })

    const signOut = await request(app, "/auth/sign-out", { method: "POST", headers: { cookie } })
    expect(signOut.status).toBe(200)

    const after = await request(app, "/me", { headers: { cookie } })
    expect(after.status).toBe(401)
  })

  it("accepts the bearer token returned at sign-up, for non-browser clients", async () => {
    const { token, email } = await signUp(app)
    expect(token).toBeTruthy()

    const me = await app.request("/me", { headers: { authorization: `Bearer ${token}` } })
    expect(me.status).toBe(200)
    expect(await me.json()).toMatchObject({ user: { email } })
  })

  it("signs in with the right password only", async () => {
    const { email, password } = await signUp(app)

    const wrong = await request(app, "/auth/sign-in/email", {
      method: "POST",
      body: JSON.stringify({ email, password: "not-the-password" }),
    })
    expect(wrong.status).toBe(401)

    const right = await request(app, "/auth/sign-in/email", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    })
    expect(right.status).toBe(200)
  })

  it("treats emails case-insensitively and rejects duplicates", async () => {
    const email = uniqueEmail()
    await signUp(app, email)

    const duplicate = await signUp(app, email.toUpperCase())
    expect(duplicate.response.status).toBe(422)
  })

  it("rejects passwords shorter than 8 characters", async () => {
    const { response } = await signUp(app, uniqueEmail(), "short")
    expect(response.status).toBe(400)
  })

  it.each([
    ["no credentials", {}],
    ["a malformed bearer token", { authorization: "Bearer not-a-real-token" }],
    ["an unknown session cookie", { cookie: "better-auth.session_token=forged" }],
  ])("returns the 401 error envelope for %s", async (_, headers) => {
    const response = await app.request("/me", { headers })
    expect(response.status).toBe(401)
    expect(await response.json()).toEqual({
      error: { code: "UNAUTHENTICATED", message: "Sign in to continue." },
    })
  })

  it("gives two accounts different identities", async () => {
    const first = await signUp(app)
    const second = await signUp(app)

    const [a, b] = await Promise.all(
      [first, second].map(async ({ cookie }) => {
        const response = await request(app, "/me", { headers: { cookie } })
        return (await response.json()) as { user: { id: string; email: string } }
      }),
    )
    expect(a?.user.id).not.toBe(b?.user.id)
    expect(a?.user.email).toBe(first.email)
    expect(b?.user.email).toBe(second.email)
  })

  it("forbids admin endpoints for ordinary users", async () => {
    const { cookie } = await signUp(app)
    const response = await request(app, "/auth/admin/list-users", { headers: { cookie } })
    expect(response.status).toBe(403)
  })
})

describe("rate limiting", () => {
  it("limits repeated sign-in attempts from one address", async () => {
    const { email } = await signUp(app)
    const attempt = () =>
      request(app, "/auth/sign-in/email", {
        method: "POST",
        headers: { "cf-connecting-ip": "203.0.113.7" },
        body: JSON.stringify({ email, password: "not-the-password" }),
      })

    const statuses: number[] = []
    for (let i = 0; i < 5; i++) statuses.push((await attempt()).status)
    expect(statuses).toContain(429)
  })
})

describe("health", () => {
  it("reports ready when the database answers", async () => {
    const response = await app.request("/health")
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: "ok" })
  })
})
