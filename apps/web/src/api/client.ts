import type { AppType } from "api/app-type"
import { hc } from "hono/client"
import { apiUrl } from "../config"
import { recheckSession } from "../features/auth/auth-client"

/**
 * Typed client for the GIF Share API. Sends the session cookie with every request, and asks the
 * auth client to re-check the session when the API answers 401, so an expired session signs out.
 */
export const api = hc<AppType>(apiUrl, {
  init: { credentials: "include" },
  fetch: fetchWithSessionCheck,
})

async function fetchWithSessionCheck(input: RequestInfo | URL, init?: RequestInit) {
  const response = await fetch(input, init)
  if (response.status === 401) recheckSession()
  return response
}

/**
 * A failed API call, carrying the stable error code from the response envelope and, for 429,
 * how many seconds the API asked us to wait.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(message)
  }
}

/** Reads the `{"error":{"code","message"}}` envelope from a fetch response. */
export async function readError(response: Response): Promise<ApiError> {
  const body: unknown = await response.json().catch(() => undefined)
  return apiErrorFrom(response.status, body, response.headers.get("Retry-After"))
}

/** Builds an `ApiError` from a parsed body, falling back to a generic message. */
export function apiErrorFrom(status: number, body: unknown, retryAfter?: string | null): ApiError {
  const error = isErrorEnvelope(body) ? body.error : undefined
  return new ApiError(
    status,
    error?.code ?? "UNKNOWN",
    error?.message ?? "Something went wrong. Try again.",
    parseRetryAfter(retryAfter),
  )
}

/** Retry-After in its seconds form; the API never sends the date form. */
function parseRetryAfter(value: string | null | undefined): number | undefined {
  const seconds = Number(value)
  return value && Number.isInteger(seconds) && seconds >= 0 ? seconds : undefined
}

function isErrorEnvelope(body: unknown): body is { error: { code: string; message: string } } {
  if (typeof body !== "object" || body === null || !("error" in body)) return false
  const { error } = body
  return typeof error === "object" && error !== null && "code" in error && "message" in error
}
