import { describe, expect, it } from "vitest"
import { addTag, nameError } from "./gif-rules"

describe("nameError", () => {
  it("requires a non-blank name of at most 255 characters", () => {
    expect(nameError("  ")).toBe("Enter a name.")
    expect(nameError("x".repeat(256))).toMatch(/at most 255/)
    expect(nameError(` ${"x".repeat(255)} `)).toBeNull()
  })
})

describe("addTag", () => {
  it("adds a trimmed tag and ignores blank input", () => {
    expect(addTag(["a"], "  b ")).toEqual({ tags: ["a", "b"] })
    const tags = ["a"]
    expect(addTag(tags, "   ").tags).toBe(tags)
  })

  it("rejects duplicates ignoring case", () => {
    expect(addTag(["Cat"], "cat")).toEqual({ tags: ["Cat"], error: '"cat" is already a tag.' })
  })

  it("enforces 50 characters and 20 tags", () => {
    expect(addTag([], "x".repeat(51)).error).toMatch(/at most 50/)
    const twenty = Array.from({ length: 20 }, (_, i) => `t${i}`)
    expect(addTag(twenty, "one more").error).toMatch(/at most 20/)
  })
})
