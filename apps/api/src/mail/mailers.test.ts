import { afterEach, describe, expect, it, vi } from "vitest"
import type { MailMessage } from "./mailer"
import { createMailpitMailer } from "./mailpit-mailer"
import { createResendMailer } from "./resend-mailer"

const message: MailMessage = {
  to: "reader@example.test",
  subject: "Reset your password",
  text: "Open https://example.test/reset",
  html: "<p>Open the link</p>",
}

afterEach(() => vi.unstubAllGlobals())

describe("Mailpit mailer", () => {
  it("posts the message to Mailpit's send API with the sender split into name and address", async () => {
    const fetch = stubFetch(200)
    const mailer = createMailpitMailer({
      url: "http://127.0.0.1:8025",
      from: "GIF Share <no-reply@gif-share.test>",
    })

    await mailer.send(message)

    const [url, init] = firstCall(fetch)
    expect(String(url)).toBe("http://127.0.0.1:8025/api/v1/send")
    expect(JSON.parse(init.body)).toEqual({
      From: { Email: "no-reply@gif-share.test", Name: "GIF Share" },
      To: [{ Email: "reader@example.test" }],
      Subject: "Reset your password",
      Text: "Open https://example.test/reset",
      HTML: "<p>Open the link</p>",
    })
  })

  it("accepts a bare sender address", async () => {
    const fetch = stubFetch(200)
    await createMailpitMailer({ url: "http://mailpit:8025", from: "a@b.test" }).send(message)
    expect(JSON.parse(firstCall(fetch)[1].body).From).toEqual({ Email: "a@b.test" })
  })

  it("throws with the status, not the body, when Mailpit rejects the message", async () => {
    stubFetch(500)
    const mailer = createMailpitMailer({ url: "http://127.0.0.1:8025", from: "a@b.test" })
    const error = await mailer.send(message).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).toBe("Mailpit rejected the message with status 500.")
  })
})

describe("Resend mailer", () => {
  it("posts the message to Resend with the API key as a bearer token", async () => {
    const fetch = stubFetch(200)
    const mailer = createResendMailer({ apiKey: "re_test", from: "GIF Share <no-reply@a.test>" })

    await mailer.send(message)

    const [url, init] = firstCall(fetch)
    expect(url).toBe("https://api.resend.com/emails")
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer re_test")
    expect(JSON.parse(init.body)).toEqual({
      from: "GIF Share <no-reply@a.test>",
      to: ["reader@example.test"],
      subject: "Reset your password",
      text: "Open https://example.test/reset",
      html: "<p>Open the link</p>",
    })
  })

  it("throws with the status and leaves the key out of the error", async () => {
    stubFetch(403)
    const mailer = createResendMailer({ apiKey: "re_secret", from: "a@b.test" })
    const error = await mailer.send(message).catch((caught: unknown) => caught)
    expect((error as Error).message).toBe("Resend rejected the message with status 403.")
    expect((error as Error).message).not.toContain("re_secret")
  })
})

function stubFetch(status: number) {
  const fetch = vi.fn(async (_url: URL | string, _init: RequestInit & { body: string }) => {
    return new Response(null, { status })
  })
  vi.stubGlobal("fetch", fetch)
  return fetch
}

function firstCall(fetch: ReturnType<typeof stubFetch>) {
  const call = fetch.mock.calls[0]
  if (!call) throw new Error("fetch was not called")
  return call
}
