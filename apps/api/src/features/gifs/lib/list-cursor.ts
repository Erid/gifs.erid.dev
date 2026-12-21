import { z } from "@hono/zod-openapi"
import { AppError } from "../../../http/errors"

/**
 * Where the next page of a GIF list starts: just after this GIF, in newest-first order.
 * `createdAt` is Postgres's own text for the timestamp, which keeps microseconds. A JS `Date`
 * would round to milliseconds and skip GIFs created within the same millisecond.
 */
export type ListCursor = z.infer<typeof cursorSchema>

const cursorSchema = z.object({
  // Postgres's text form, such as "2026-12-16 19:11:09.123456+00". Checked here so a tampered
  // cursor is a 400, not a failed cast in the query.
  createdAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d{1,6})?[+-]\d{2}(:\d{2})?$/),
  id: z.uuid(),
})

/**
 * Opaque to clients: they only send back what the previous page returned. The JSON is plain ASCII
 * (a UUID and a timestamp), so the web-standard `btoa` is enough.
 */
export function encodeCursor(cursor: ListCursor): string {
  return btoa(JSON.stringify(cursor))
}

export function decodeCursor(text: string): ListCursor {
  try {
    return cursorSchema.parse(JSON.parse(atob(text)))
  } catch {
    throw new AppError(400, "INVALID_CURSOR", "This page link is not valid. Reload the list.")
  }
}
