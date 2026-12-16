import { expect } from "@playwright/test"

/** The Mailpit inbox the E2E API sends to (compose.yaml locally, a service in CI). */
export const MAILPIT_URL = process.env.E2E_MAILPIT_URL ?? "http://127.0.0.1:8025"

type MessageSummary = { ID: string; Subject: string }

/**
 * Waits for an email to `to` with this subject and returns the link in it. Each journey uses a
 * unique address, so the search only ever sees that journey's mail.
 */
export async function linkFromEmail(to: string, subject: string): Promise<URL> {
  let id: string | undefined
  await expect
    .poll(
      async () => {
        const search = new URL("/api/v1/search", MAILPIT_URL)
        search.searchParams.set("query", `to:"${to}" subject:"${subject}"`)
        const { messages } = (await (await fetch(search)).json()) as { messages: MessageSummary[] }
        id = messages.find((message) => message.Subject === subject)?.ID
        return id
      },
      { message: `waiting for “${subject}” to ${to}` },
    )
    .toBeTruthy()

  const message = (await (await fetch(new URL(`/api/v1/message/${id}`, MAILPIT_URL))).json()) as {
    Text: string
  }
  const link = /https?:\/\/\S+/.exec(message.Text)?.[0]
  if (!link) throw new Error(`No link in “${subject}”`)
  return new URL(link)
}
