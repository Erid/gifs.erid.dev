import { describe, expect, it } from "vitest"
import { resetPasswordEmail, verifyEmailEmail } from "./emails"

/** A link with several query parameters and characters HTML must escape. */
const url =
  'https://example.com/reset-password?token=abc123&callbackURL=https%3A%2F%2Fexample.com%2F%3Fverified%3D1&note="<\'>"'

const templates = [
  {
    name: "password reset",
    email: resetPasswordEmail("ada@example.com", url),
    subject: "Reset your Loopshelf password",
    action: "Choose a new password",
    unexpected: "If you didn't ask for this, ignore this email.",
  },
  {
    name: "email confirmation",
    email: verifyEmailEmail("ada@example.com", url),
    subject: "Confirm your Loopshelf email",
    action: "Confirm email",
    unexpected: "If you didn't create an account, ignore this email.",
  },
]

describe.each(templates)("$name email", ({ email, subject, action, unexpected }) => {
  it("is addressed and named for Loopshelf", () => {
    expect(email.to).toBe("ada@example.com")
    expect(email.subject).toBe(subject)
    expect(email.text.startsWith("Loopshelf\n\n")).toBe(true)
    expect(visibleText(email.html)).toMatch(/^Loopshelf /)
  })

  it("gives the plain-text reader the exact link, once, after the action", () => {
    expect(email.text).toContain(`${action}:\n${url}\n`)
    expect(email.text.match(/https?:\/\/\S+/g)).toEqual([url])
  })

  it("links the button and the fallback to the same destination as the text", () => {
    const hrefs = [...email.html.matchAll(/href="([^"]*)"/g)].map((match) => decode(match[1]!))
    expect(hrefs).toEqual([url, url])
    const button = /<a\s[^>]*>([^<]*)<\/a\s*>/.exec(email.html)
    expect(button?.[1]?.trim()).toBe(action)
  })

  it("escapes the link everywhere in the HTML", () => {
    expect(email.html).not.toContain(url)
    for (const [, href] of email.html.matchAll(/href="([^"]*)"/g)) {
      expect(href).not.toMatch(/[<>'"]|&(?!amp;|quot;|lt;|gt;|#39;)/)
    }
  })

  it("tells someone who didn't ask what to do, in both bodies", () => {
    expect(email.text).toContain(unexpected)
    expect(visibleText(email.html)).toContain(unexpected)
  })
})

describe("password reset email", () => {
  it("says the link works for one hour, in both bodies", () => {
    const email = resetPasswordEmail("ada@example.com", url)
    expect(email.text).toContain("The link works for one hour.")
    expect(visibleText(email.html)).toContain("The link works for one hour.")
  })
})

/** The body as a reader sees it: no head, no tags, single spaces. */
function visibleText(html: string) {
  const body = html.slice(html.indexOf("<body"))
  const withoutPreheader = body.replace(/<div style="display: none[^>]*>[^<]*<\/div>/, "")
  return decode(withoutPreheader.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim()
}

/** Reverses the entity escaping `hono/html` applies to interpolated values. */
function decode(escaped: string) {
  return escaped
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&#160;", " ")
    .replaceAll("&amp;", "&")
}
