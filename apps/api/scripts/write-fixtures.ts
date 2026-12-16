// Writes the sample files in tests/fixtures/. Run with `pnpm --filter api fixtures`.
// The GIFs are generated here, so they are free to redistribute (see tests/fixtures/README.md).
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { makeGif } from "../test/gif-fixtures.ts"

const outDir = join(dirname(fileURLToPath(import.meta.url)), "../../../tests/fixtures")
mkdirSync(outDir, { recursive: true })

const sunrise = makeGif({
  width: 96,
  height: 64,
  palette: [
    [30, 27, 75],
    [88, 28, 135],
    [190, 24, 93],
    [249, 115, 22],
    [250, 204, 21],
  ],
  paint: (_x, y) => Math.min(4, Math.floor((y / 64) * 5)),
})

const checkers = makeGif({
  width: 64,
  height: 64,
  frames: 2,
  delay: 400,
  palette: [
    [15, 23, 42],
    [99, 102, 241],
  ],
  paint: (x, y, frame) => (Math.floor(x / 8) + Math.floor(y / 8) + frame) % 2,
})

const pulse = makeGif({
  width: 64,
  height: 64,
  frames: 6,
  delay: 120,
  palette: [
    [248, 250, 252],
    [16, 185, 129],
  ],
  paint: (x, y, frame) => {
    const radius = 6 + frame * 4
    return (x - 32) ** 2 + (y - 32) ** 2 <= radius ** 2 ? 1 : 0
  },
})

writeFileSync(join(outDir, "sunrise.gif"), sunrise)
writeFileSync(join(outDir, "checkers.gif"), checkers)
writeFileSync(join(outDir, "pulse.gif"), pulse)
writeFileSync(join(outDir, "not-a-gif.gif"), "This is plain text pretending to be a GIF.\n")
writeFileSync(join(outDir, "truncated.gif"), pulse.subarray(0, Math.floor(pulse.length / 2)))

console.log(`Wrote fixtures to ${outDir}`)
