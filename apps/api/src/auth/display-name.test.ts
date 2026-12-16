import { describe, expect, it } from "vitest"
import { displayNameOf, usernameOf } from "./display-name"

describe("display names", () => {
  it("prefer the spelling the owner chose", () => {
    const user = { email: "ada@example.com", username: "ada.l", displayUsername: "Ada.L" }
    expect(usernameOf(user)).toBe("Ada.L")
    expect(displayNameOf(user)).toBe("Ada.L")
  })

  it("fall back to the stored username, then to the email before the @", () => {
    expect(displayNameOf({ email: "ada@example.com", username: "ada.l" })).toBe("ada.l")
    const older = { email: "grace.hopper@example.com", username: null, displayUsername: null }
    expect(usernameOf(older)).toBeNull()
    expect(displayNameOf(older)).toBe("grace.hopper")
  })
})
