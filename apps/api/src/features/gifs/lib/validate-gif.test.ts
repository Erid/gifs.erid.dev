import { describe, expect, it } from "vitest"
import { makeGif } from "../../../../test/gif-fixtures"
import { MAX_GIF_DIMENSION, validateGif } from "./validate-gif"

describe("validateGif", () => {
  it("accepts a static GIF", () => {
    expect(validateGif(makeGif())).toEqual({ ok: true, frames: 1, width: 4, height: 4 })
  })

  it("accepts an animated GIF and counts its frames", () => {
    expect(validateGif(makeGif({ frames: 5 }))).toEqual({
      ok: true,
      frames: 5,
      width: 4,
      height: 4,
    })
  })

  it("accepts the older GIF87a signature", () => {
    const gif = makeGif()
    gif.set(new TextEncoder().encode("GIF87a"), 0)
    expect(validateGif(gif).ok).toBe(true)
  })

  it.each([
    ["plain text", new TextEncoder().encode("hello, I am not a GIF")],
    ["a PNG header", Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
    ["an empty file", new Uint8Array()],
  ])("rejects %s", (_, bytes) => {
    expect(validateGif(bytes).ok).toBe(false)
  })

  it("reports the logical screen size", () => {
    expect(validateGif(makeGif({ width: 16, height: 9 }))).toMatchObject({ width: 16, height: 9 })
  })

  it("rejects a GIF cut short at any point", () => {
    const gif = makeGif({ width: 16, height: 16, frames: 3 })
    for (const length of [6, 13, 20, Math.floor(gif.length / 2), gif.length - 1]) {
      expect(validateGif(gif.subarray(0, length))).toMatchObject({ ok: false })
    }
  })

  it("rejects a GIF with garbage instead of a trailer", () => {
    const gif = makeGif()
    gif[gif.length - 1] = 0x00
    expect(validateGif(gif)).toEqual({ ok: false, reason: "The GIF contains an unknown block." })
  })

  it("rejects dimensions above the limit", () => {
    const gif = makeGif()
    const tooWide = MAX_GIF_DIMENSION + 1
    gif[6] = tooWide & 0xff
    gif[7] = tooWide >> 8
    expect(validateGif(gif)).toMatchObject({ ok: false, reason: expect.stringContaining("pixels") })
  })

  it("rejects a sub-block that claims more bytes than exist", () => {
    const gif = makeGif()
    // Overwrite the trailer with a comment extension whose sub-block length overruns the file.
    const corrupted = new Uint8Array([...gif.subarray(0, gif.length - 1), 0x21, 0xfe, 0xff, 0x01])
    expect(validateGif(corrupted)).toEqual({ ok: false, reason: "The GIF is incomplete." })
  })
})
