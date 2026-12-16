import type { AppType } from "api/app-type"
import { hc } from "hono/client"
import { apiUrl } from "../config"

/** Typed client for the GIF Share API. Sends the session cookie with every request. */
export const api = hc<AppType>(apiUrl, { init: { credentials: "include" } })

/** A failed API call, carrying the stable error code from the response envelope. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

/** Reads the `{"error":{"code","message"}}` envelope, falling back to a generic message. */
export async function readError(response: Response): Promise<ApiError> {
  const body: unknown = await response.json().catch(() => undefined)
  const error = isErrorEnvelope(body) ? body.error : undefined
  return new ApiError(
    response.status,
    error?.code ?? "UNKNOWN",
    error?.message ?? "Something went wrong. Try again.",
  )
}

function isErrorEnvelope(body: unknown): body is { error: { code: string; message: string } } {
  if (typeof body !== "object" || body === null || !("error" in body)) return false
  const { error } = body
  return typeof error === "object" && error !== null && "code" in error && "message" in error
}
