import { afterAll, describe, expect, it } from "vitest"
import { getPlatformProxy } from "wrangler"
import type { FileStorage } from "./file-storage"
import { createMemoryStorage } from "./memory-storage"
import { createR2Storage } from "./r2-storage"

// The same behaviour is required of every adapter. R2 comes from wrangler's local simulation of
// the GIFS binding in wrangler.jsonc; `persist: false` keeps it away from developer data.
const platform = await getPlatformProxy<Env>({ persist: false })
afterAll(() => platform.dispose())

const adapters: [string, () => Promise<FileStorage>][] = [
  ["memory", async () => createMemoryStorage()],
  ["R2", async () => createR2Storage(platform.env.GIFS)],
]

describe.each(adapters)("%s storage", (_, create) => {
  it("returns stored bytes and their size", async () => {
    const storage = await create()
    const bytes = Uint8Array.from([1, 2, 3, 4])
    await storage.put("gifs/a", bytes, "image/gif")

    const object = await storage.get("gifs/a")
    expect(object?.size).toBe(4)
    expect(new Uint8Array(await new Response(object?.body).arrayBuffer())).toEqual(bytes)
  })

  it("returns null for a missing key", async () => {
    const storage = await create()
    expect(await storage.get("gifs/missing")).toBeNull()
  })

  it("deletes objects, treating missing ones as already deleted", async () => {
    const storage = await create()
    await storage.put("gifs/b", Uint8Array.from([9]), "image/gif")

    await storage.delete(["gifs/b", "gifs/never-existed"])
    await storage.delete([])

    expect(await storage.get("gifs/b")).toBeNull()
  })
})
