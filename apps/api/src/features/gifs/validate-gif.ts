export const MAX_GIF_BYTES = 10_000_000
export const MAX_GIF_DIMENSION = 8192
export const MAX_GIF_FRAMES = 10_000

/** A valid GIF reports its logical screen size, which the grid uses to keep the aspect ratio. */
export type GifCheck =
  { ok: true; frames: number; width: number; height: number } | { ok: false; reason: string }

/**
 * Checks that bytes form a complete, well-structured GIF without decoding pixels: the header,
 * screen descriptor, every extension and image block, and the trailer. Work is bounded by the
 * file size, so hostile input cannot make it loop or allocate.
 */
export function validateGif(bytes: Uint8Array): GifCheck {
  try {
    return { ok: true, ...readGif(new ByteReader(bytes)) }
  } catch (error) {
    if (error instanceof InvalidGif) return { ok: false, reason: error.message }
    throw error
  }
}

class InvalidGif extends Error {}

const EXTENSION = 0x21
const IMAGE = 0x2c
const TRAILER = 0x3b

function readGif(reader: ByteReader): { frames: number; width: number; height: number } {
  const signature = reader.ascii(6)
  if (signature !== "GIF87a" && signature !== "GIF89a") {
    throw new InvalidGif("The file is not a GIF.")
  }

  const width = reader.u16()
  const height = reader.u16()
  checkDimensions(width, height)
  const flags = reader.u8()
  reader.skip(2) // background colour index, pixel aspect ratio
  skipColorTable(reader, flags)

  let frames = 0
  for (;;) {
    const block = reader.u8()
    if (block === TRAILER) break
    if (block === EXTENSION) {
      reader.skip(1) // extension label
      skipSubBlocks(reader)
    } else if (block === IMAGE) {
      frames += 1
      if (frames > MAX_GIF_FRAMES) throw new InvalidGif("The GIF has too many frames.")
      readImage(reader)
    } else {
      throw new InvalidGif("The GIF contains an unknown block.")
    }
  }

  if (frames === 0) throw new InvalidGif("The GIF has no frames.")
  return { frames, width, height }
}

function readImage(reader: ByteReader) {
  reader.skip(4) // left, top
  checkDimensions(reader.u16(), reader.u16())
  skipColorTable(reader, reader.u8())
  const minimumCodeSize = reader.u8()
  if (minimumCodeSize < 2 || minimumCodeSize > 8) {
    throw new InvalidGif("The GIF has corrupt image data.")
  }
  skipSubBlocks(reader)
}

function checkDimensions(width: number, height: number) {
  if (width === 0 || height === 0 || width > MAX_GIF_DIMENSION || height > MAX_GIF_DIMENSION) {
    throw new InvalidGif(`GIF dimensions must be between 1 and ${MAX_GIF_DIMENSION} pixels.`)
  }
}

/** The top bit of a descriptor's flags marks a colour table; the low 3 bits give its size. */
function skipColorTable(reader: ByteReader, flags: number) {
  if (flags & 0x80) reader.skip(3 * 2 ** ((flags & 0x07) + 1))
}

/** Data is split into sub-blocks of up to 255 bytes, each prefixed by its length; 0 ends them. */
function skipSubBlocks(reader: ByteReader) {
  for (let size = reader.u8(); size !== 0; size = reader.u8()) {
    reader.skip(size)
  }
}

class ByteReader {
  private offset = 0

  constructor(private readonly bytes: Uint8Array) {}

  u8(): number {
    this.ensure(1)
    return this.bytes[this.offset++]!
  }

  /** GIF stores 16-bit numbers little-endian. */
  u16(): number {
    return this.u8() | (this.u8() << 8)
  }

  ascii(length: number): string {
    this.ensure(length)
    const text = String.fromCharCode(...this.bytes.subarray(this.offset, this.offset + length))
    this.offset += length
    return text
  }

  skip(length: number) {
    this.ensure(length)
    this.offset += length
  }

  private ensure(length: number) {
    if (this.offset + length > this.bytes.length) {
      throw new InvalidGif("The GIF is incomplete.")
    }
  }
}
