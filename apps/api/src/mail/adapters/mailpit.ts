import { MailDeliveryError, type Mailer } from "../mailer"

/**
 * Sends through Mailpit's HTTP API, which works inside Workers (SMTP does not).
 * `from` is a display address such as `Loopshelf <no-reply@example.test>`.
 * See https://mailpit.axllent.org/docs/api-v1/view.html#post-/api/v1/send
 */
export function createMailpitMailer({ url, from }: { url: string; from: string }): Mailer {
  const sender = parseAddress(from)
  return {
    async send({ to, subject, text, html }) {
      const response = await fetch(new URL("/api/v1/send", url), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          From: sender,
          To: [{ Email: to }],
          Subject: subject,
          Text: text,
          HTML: html,
        }),
      })
      if (!response.ok) throw new MailDeliveryError("Mailpit", response.status)
    },
  }
}

/** Splits `Name <email>` into Mailpit's fields. A bare address has no name. */
function parseAddress(address: string): { Email: string; Name?: string } {
  const open = address.lastIndexOf("<")
  if (open === -1 || !address.trimEnd().endsWith(">")) return { Email: address.trim() }
  const email = address.slice(open + 1, address.lastIndexOf(">")).trim()
  const name = address.slice(0, open).trim()
  return name ? { Email: email, Name: name } : { Email: email }
}
