/** One outgoing email. Bodies carry sign-in tokens, so nothing here is ever logged. */
export type MailMessage = {
  to: string
  subject: string
  text: string
  html: string
}

/**
 * Sends email. Adapters live in `adapters/`: Mailpit (local, E2E, CI), Resend (production) and
 * memory (tests).
 */
export type Mailer = {
  send(message: MailMessage): Promise<void>
}

/** Thrown when the mail service rejects a message. Holds the status only, never the body. */
export class MailDeliveryError extends Error {
  constructor(service: string, status: number) {
    super(`${service} rejected the message with status ${status}.`)
    this.name = "MailDeliveryError"
  }
}
