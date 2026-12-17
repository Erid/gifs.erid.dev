import type { Mailer, MailMessage } from "../mailer"

/** Keeps sent messages in memory, so tests can read the links in them. */
export function createMemoryMailer(): Mailer & { sent: MailMessage[] } {
  const sent: MailMessage[] = []
  return {
    sent,
    async send(message) {
      sent.push(message)
    },
  }
}
