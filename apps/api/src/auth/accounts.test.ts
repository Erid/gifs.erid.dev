import { describe, expect, it, vi } from "vitest"
import { makeGif } from "../../test/gif-fixtures"
import {
  createTestApp,
  request,
  signUp,
  testConfig,
  uniqueEmail,
  uniqueUsername,
  uploadGif,
  type GifItem,
} from "../../test/helpers"
import { MailDeliveryError } from "../mail/mailer"
import { createMemoryMailer } from "../mail/adapters/memory"
import { createMemoryStorage } from "../storage/adapters/memory"

const mailer = createMemoryMailer()
const app = createTestApp(createMemoryStorage(), {}, mailer)

describe("email verification", () => {
  it("emails a link at sign-up that verifies the address and returns to the library", async () => {
    const { email, cookie } = await signUp(app)
    expect(await emailVerified(cookie)).toBe(false)

    const link = linkIn(mailTo(email, "Confirm your GIF Share email"))
    expect(link.origin + link.pathname).toBe(`${testConfig.publicOrigin}/auth/verify-email`)

    const response = await request(app, link.pathname + link.search)
    expect(response.status).toBe(302)
    expect(response.headers.get("location")).toBe(`${testConfig.webOrigin}/?verified=1`)
    expect(await emailVerified(cookie)).toBe(true)
  })

  it("ignores a destination chosen by the client", async () => {
    const email = uniqueEmail()
    await request(app, "/auth/sign-up/email", {
      method: "POST",
      body: JSON.stringify({
        email,
        password: "correct-horse-1",
        name: "",
        username: uniqueUsername(),
        callbackURL: "/x",
      }),
    })
    const link = linkIn(mailTo(email, "Confirm your GIF Share email"))
    expect(link.searchParams.get("callbackURL")).toBe(`${testConfig.webOrigin}/?verified=1`)
  })

  it("returns to the library with an error for a bad link", async () => {
    const response = await request(
      app,
      `/auth/verify-email?token=not-a-token&callbackURL=${encodeURIComponent(`${testConfig.webOrigin}/?verified=1`)}`,
    )
    expect(response.status).toBe(302)
    expect(response.headers.get("location")).toMatch(/\/\?verified=1&error=INVALID_TOKEN$/)
  })

  it("resends on request, a few times a minute at most", async () => {
    const { email, cookie } = await signUp(app)
    const resend = () =>
      request(app, "/auth/send-verification-email", {
        method: "POST",
        headers: { cookie, "cf-connecting-ip": "203.0.113.20" },
        body: JSON.stringify({ email }),
      })

    const statuses: number[] = []
    for (let i = 0; i < 4; i++) statuses.push((await resend()).status)
    expect(statuses).toEqual([200, 200, 200, 429])
    expect(mailsTo(email)).toHaveLength(4)
  })
})

describe("password reset", () => {
  it("answers the same for an unknown address and sends nothing", async () => {
    const email = uniqueEmail()
    const response = await requestReset(email)
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ status: true })
    expect(mailsTo(email)).toHaveLength(0)
  })

  it("emails a web link whose token sets a new password and signs out every session", async () => {
    const { email, password, cookie } = await signUp(app)
    expect((await requestReset(email)).status).toBe(200)

    const link = linkIn(mailTo(email, "Reset your GIF Share password"))
    expect(link.origin + link.pathname).toBe(`${testConfig.webOrigin}/reset-password`)
    const reset = await request(app, "/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token: link.searchParams.get("token"), newPassword: "new-horse-22" }),
    })
    expect(reset.status).toBe(200)

    expect((await request(app, "/me", { headers: { cookie } })).status).toBe(401)
    expect((await signIn(email, password)).status).toBe(401)
    expect((await signIn(email, "new-horse-22")).status).toBe(200)
  })

  it("rejects a made-up token", async () => {
    const response = await request(app, "/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token: "made-up", newPassword: "new-horse-22" }),
    })
    expect(response.status).toBe(400)
  })

  it("allows a few requests a minute from one address", async () => {
    const statuses: number[] = []
    for (let i = 0; i < 4; i++) {
      statuses.push((await requestReset(uniqueEmail(), "203.0.113.21")).status)
    }
    expect(statuses).toEqual([200, 200, 200, 429])
  })
})

describe("mail failures", () => {
  it("still answers the request and logs the status only, never the message", async () => {
    const failing = createTestApp(
      createMemoryStorage(),
      {},
      {
        send: () => Promise.reject(new MailDeliveryError("Mailpit", 503)),
      },
    )
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      const { response } = await signUp(failing)
      expect(response.status).toBe(200)
      await vi.waitFor(() => expect(log).toHaveBeenCalled())
      expect(log.mock.calls).toEqual([
        ["Account email not sent:", "Mailpit rejected the message with status 503."],
      ])
    } finally {
      log.mockRestore()
    }
  })
})

describe("account deletion", () => {
  it("requires the password, even from a fresh session", async () => {
    const { cookie } = await signUp(app)

    const missing = await deleteAccount(cookie, {})
    expect(missing.status).toBe(400)
    expect(await missing.json()).toMatchObject({ code: "PASSWORD_REQUIRED" })

    const wrong = await deleteAccount(cookie, { password: "not-the-password" })
    expect(wrong.status).toBe(400)
    expect((await request(app, "/me", { headers: { cookie } })).status).toBe(200)
  })

  it("removes the account, its GIFs and its share links", async () => {
    const { email, password, cookie } = await signUp(app)
    const gif = (await (await uploadGif(app, cookie, makeGif(), "a.gif")).json()) as GifItem
    const shared = await request(app, `/gifs/${gif.id}/share-link`, {
      method: "POST",
      headers: { cookie },
    })
    const { url } = (await shared.json()) as { url: string }
    const sharedGif = new URL(url).pathname.replace(/^\/s\//, "/shares/")
    expect((await request(app, sharedGif)).status).toBe(200)

    const response = await deleteAccount(cookie, { password })
    expect(response.status).toBe(200)

    expect((await request(app, sharedGif)).status).toBe(404)
    expect((await request(app, "/me", { headers: { cookie } })).status).toBe(401)
    expect((await signIn(email, password)).status).toBe(401)
  })
})

function requestReset(email: string, ip?: string) {
  return request(app, "/auth/request-password-reset", {
    method: "POST",
    headers: ip ? { "cf-connecting-ip": ip } : {},
    body: JSON.stringify({ email }),
  })
}

function signIn(email: string, password: string) {
  return request(app, "/auth/sign-in/email", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  })
}

function deleteAccount(cookie: string, body: { password?: string }) {
  return request(app, "/auth/delete-user", {
    method: "POST",
    headers: { cookie },
    body: JSON.stringify(body),
  })
}

async function emailVerified(cookie: string): Promise<boolean> {
  const response = await request(app, "/auth/get-session", { headers: { cookie } })
  const session = (await response.json()) as { user: { emailVerified: boolean } }
  return session.user.emailVerified
}

function mailsTo(email: string) {
  return mailer.sent.filter((message) => message.to === email)
}

function mailTo(email: string, subject: string) {
  const message = mailsTo(email).find((sent) => sent.subject === subject)
  if (!message) throw new Error(`No "${subject}" email to ${email}`)
  return message
}

/** The one link in the plain-text body. */
function linkIn(message: { text: string }): URL {
  const match = /https?:\/\/\S+/.exec(message.text)
  if (!match) throw new Error("No link in the email")
  return new URL(match[0])
}
