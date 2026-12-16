import { describe, expect, it } from "vitest"
import { displayName } from "./display-name"

describe("displayName", () => {
  it("prefers the username as its owner spelled it", () => {
    expect(
      displayName({ email: "ada@example.com", username: "ada.l", displayUsername: "Ada.L" }),
    ).toBe("Ada.L")
  })

  it("uses the stored username when there is no display spelling", () => {
    expect(
      displayName({ email: "ada@example.com", username: "ada.l", displayUsername: null }),
    ).toBe("ada.l")
  })

  it("falls back to the part of the email before the @ for older accounts", () => {
    expect(displayName({ email: "ada.lovelace@example.com", username: null })).toBe("ada.lovelace")
    expect(displayName({ email: "ada@example.com" })).toBe("ada")
  })
})
