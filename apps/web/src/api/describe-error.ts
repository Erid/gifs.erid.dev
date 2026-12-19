import { ApiError } from "./client"

export const OFFLINE_MESSAGE = "Can’t reach Loopshelf. Check your connection and try again."
const FALLBACK_MESSAGE = "Something went wrong. Try again."

/**
 * Turns any error the app can meet into a sentence for the person using it. The API's own
 * messages are written for people already; browser errors such as "Failed to fetch" are not.
 */
export function describeError(error: unknown): string {
  if (isNetworkError(error)) return OFFLINE_MESSAGE
  if (error instanceof ApiError) {
    if (error.status === 429) return tooManyRequests(error.retryAfterSeconds)
    if (error.status === 503) return "Loopshelf is busy right now. Try again in a moment."
    if (error.status >= 500) return FALLBACK_MESSAGE
    return error.message
  }
  // Better Auth reports failures as plain `{ status, message }` objects. Thrown errors are bugs,
  // whose messages mean nothing to the person using the app.
  if (!(error instanceof Error) && hasMessage(error)) return error.message
  return FALLBACK_MESSAGE
}

/**
 * fetch rejects with a TypeError when no response arrives, worded differently per browser;
 * matching the wording keeps a TypeError from a bug from posing as a connection problem.
 * Uploads use XHR and report status 0 instead.
 */
function isNetworkError(error: unknown): boolean {
  if (error instanceof ApiError) return error.status === 0
  return error instanceof TypeError && NETWORK_FAILURES.test(error.message)
}

// Chrome, Firefox, Safari and Node's undici, in that order.
const NETWORK_FAILURES = /^(Failed to fetch|NetworkError when attempting|Load failed|fetch failed)/

function tooManyRequests(seconds: number | undefined): string {
  if (seconds === undefined) return "Too many requests. Wait a little and try again."
  if (seconds <= 1) return "Too many requests. Try again in a second."
  if (seconds < 90) return `Too many requests. Try again in ${seconds} seconds.`
  return `Too many requests. Try again in ${Math.ceil(seconds / 60)} minutes.`
}

function hasMessage(error: unknown): error is { message: string } {
  return (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string" &&
    error.message !== ""
  )
}
