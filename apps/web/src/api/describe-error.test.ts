import { describe, expect, it } from "vitest"
import { ApiError } from "./client"
import { describeError, OFFLINE_MESSAGE } from "./describe-error"

describe("describeError", () => {
  it.each(["Failed to fetch", "NetworkError when attempting to fetch resource.", "Load failed"])(
    "explains the browser's %j as a connection problem",
    (message) => {
      expect(describeError(new TypeError(message))).toBe(OFFLINE_MESSAGE)
    },
  )

  it("treats an upload that got no response as a connection problem", () => {
    expect(describeError(new ApiError(0, "NETWORK", "Upload failed."))).toBe(OFFLINE_MESSAGE)
  })

  it("neither blames the connection for a bug nor shows its message", () => {
    expect(describeError(new TypeError("x is undefined"))).toBe("Something went wrong. Try again.")
  })

  it("says how long to wait after too many requests", () => {
    expect(describeError(new ApiError(429, "RATE_LIMITED", "Slow down", 60))).toBe(
      "Too many requests. Try again in 60 seconds.",
    )
    expect(describeError(new ApiError(429, "RATE_LIMITED", "Slow down", 300))).toBe(
      "Too many requests. Try again in 5 minutes.",
    )
    expect(describeError(new ApiError(429, "RATE_LIMITED", "Slow down"))).toBe(
      "Too many requests. Wait a little and try again.",
    )
  })

  it("explains a busy service and hides other server failures", () => {
    expect(describeError(new ApiError(503, "STORAGE_UNAVAILABLE", "R2 down"))).toBe(
      "GIF Share is busy right now. Try again in a moment.",
    )
    expect(describeError(new ApiError(500, "INTERNAL", "stack trace"))).toBe(
      "Something went wrong. Try again.",
    )
  })

  it("keeps the API's own message for requests it refused", () => {
    expect(describeError(new ApiError(400, "INVALID_NAME", "Use at most 100 characters."))).toBe(
      "Use at most 100 characters.",
    )
  })

  it("uses Better Auth's message, and a fallback for anything else", () => {
    expect(describeError({ status: 401, message: "Invalid email or password" })).toBe(
      "Invalid email or password",
    )
    expect(describeError("boom")).toBe("Something went wrong. Try again.")
    expect(describeError({ status: 500, message: "" })).toBe("Something went wrong. Try again.")
  })
})
