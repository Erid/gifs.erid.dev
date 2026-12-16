import * as gifencModule from "gifenc"

// Vitest loads gifenc's ES module build (named exports); plain Node loads its CommonJS build
// (everything under `default`). Accept both so tests and the fixture script share this file.
const GIFEncoder = gifencModule.GIFEncoder ?? gifencModule.default.GIFEncoder

type Rgb = [number, number, number]

export type GifOptions = {
  width?: number
  height?: number
  /** One entry per frame; each pixel's colour comes from `paint`. */
  frames?: number
  palette?: Rgb[]
  /** Returns a palette index for a pixel. Defaults to diagonal stripes that shift each frame. */
  paint?: (x: number, y: number, frame: number) => number
  /** Frame delay in milliseconds. */
  delay?: number
}

const DEFAULT_PALETTE: Rgb[] = [
  [239, 68, 68],
  [234, 179, 8],
  [34, 197, 94],
  [59, 130, 246],
]

/** Builds a real, viewable GIF in memory. */
export function makeGif({
  width = 4,
  height = 4,
  frames = 1,
  palette = DEFAULT_PALETTE,
  paint = (x, y, frame) => (x + y + frame) % palette.length,
  delay = 200,
}: GifOptions = {}): Uint8Array {
  const encoder = GIFEncoder()
  for (let frame = 0; frame < frames; frame++) {
    const pixels = new Uint8Array(width * height)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) pixels[y * width + x] = paint(x, y, frame)
    }
    encoder.writeFrame(pixels, width, height, { palette, delay, repeat: 0 })
  }
  encoder.finish()
  return encoder.bytes()
}

/**
 * Grows a GIF to exactly `totalSize` bytes by inserting a comment extension before the trailer.
 * The result is still a valid GIF, which makes it ideal for size-limit tests.
 */
export function padGifTo(gif: Uint8Array, totalSize: number): Uint8Array {
  const padding = totalSize - gif.length
  if (padding === 0) return gif
  // A comment needs 3 bytes (introducer, label, terminator); a lone 1-byte remainder cannot be encoded.
  if (padding < 3 || padding === 4) throw new Error(`Cannot pad a GIF by ${padding} bytes.`)

  const comment: number[] = [0x21, 0xfe]
  let remaining = padding - 3
  while (remaining > 0) {
    let length = Math.min(255, remaining - 1)
    if (remaining - (length + 1) === 1) length -= 1
    comment.push(length, ...new Array<number>(length).fill(0x20))
    remaining -= length + 1
  }
  comment.push(0x00)

  const trailerAt = gif.length - 1
  const result = new Uint8Array(totalSize)
  result.set(gif.subarray(0, trailerAt))
  result.set(comment, trailerAt)
  result[totalSize - 1] = 0x3b
  return result
}
