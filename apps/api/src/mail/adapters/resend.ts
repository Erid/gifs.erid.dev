import { MailDeliveryError, type Mailer } from "../mailer"

/**
 * Sends through Resend's HTTP API in production. `from` must use the domain verified in Resend.
 * See https://resend.com/docs/api-reference/emails/send-email
 */
export function createResendMailer({ apiKey, from }: { apiKey: string; from: string }): Mailer {
  return {
    async send({ to, subject, text, html }) {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
        body: JSON.stringify({ from, to: [to], subject, text, html }),
      })
      if (!response.ok) throw new MailDeliveryError("Resend", response.status)
    },
  }
}
