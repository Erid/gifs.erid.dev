import { describe, expect, it } from "vitest"
import { normalizeTags, updateGifSchema } from "./metadata"

describe("normalizeTags", () => {
  it("trims, drops blanks and keeps the first spelling of duplicates", () => {
    expect(normalizeTags([" Cat ", "", "  ", "cat", "CAT", "dog"])).toEqual(["Cat", "dog"])
  })

  it("returns an empty list unchanged", () => {
    expect(normalizeTags([])).toEqual([])
  })
})

describe("updateGifSchema", () => {
  it("accepts either field alone and both together", () => {
    expect(updateGifSchema.parse({ name: " x " })).toEqual({ name: "x" })
    expect(updateGifSchema.parse({ tags: ["a", "A"] })).toEqual({ tags: ["a"] })
    expect(updateGifSchema.parse({ name: "x", tags: [] })).toEqual({ name: "x", tags: [] })
  })

  it("applies the limits after cleaning", () => {
    const twentyOne = Array.from({ length: 21 }, (_, i) => `t${i}`)
    expect(updateGifSchema.safeParse({ tags: twentyOne }).success).toBe(false)
    expect(updateGifSchema.safeParse({ tags: [...twentyOne.slice(0, 20), "T1"] }).success).toBe(
      true,
    )
    expect(updateGifSchema.safeParse({ tags: [` ${"x".repeat(50)} `] }).success).toBe(true)
    expect(updateGifSchema.safeParse({ tags: ["x".repeat(51)] }).success).toBe(false)
  })

  it("rejects unknown fields and empty bodies", () => {
    expect(updateGifSchema.safeParse({ name: "x", extra: 1 }).success).toBe(false)
    expect(updateGifSchema.safeParse({}).success).toBe(false)
  })
})
