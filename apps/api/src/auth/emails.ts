import { html } from "hono/html"
import type { MailMessage } from "../mail/mailer"

/** The link that sets a new password. Expires after an hour (Better Auth's default). */
export function resetPasswordEmail(to: string, url: string): MailMessage {
  return {
    to,
    subject: "Reset your GIF Share password",
    text: [
      "Someone asked to reset the password for your GIF Share account.",
      `Choose a new password here: ${url}`,
      "The link works for one hour. If you didn't ask for this, ignore this email.",
    ].join("\n\n"),
    html: String(
      layout(html`
        <p>Someone asked to reset the password for your GIF Share account.</p>
        <p><a href="${url}">Choose a new password</a></p>
        <p>The link works for one hour. If you didn't ask for this, ignore this email.</p>
      `),
    ),
  }
}

/** The link that confirms the address belongs to the account holder. */
export function verifyEmailEmail(to: string, url: string): MailMessage {
  return {
    to,
    subject: "Confirm your GIF Share email",
    text: [
      "Confirm that this address belongs to your GIF Share account:",
      url,
      "If you didn't create an account, ignore this email.",
    ].join("\n\n"),
    html: String(
      layout(html`
        <p>Confirm that this address belongs to your GIF Share account.</p>
        <p><a href="${url}">Confirm email</a></p>
        <p>If you didn't create an account, ignore this email.</p>
      `),
    ),
  }
}

function layout(content: ReturnType<typeof html>) {
  return html`<!doctype html>
    <html lang="en">
      <body style="font-family: system-ui, sans-serif; line-height: 1.5">
        ${content}
      </body>
    </html>`
}
