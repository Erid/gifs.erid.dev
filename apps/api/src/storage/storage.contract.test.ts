import { afterAll, describe, expect, it } from "vitest"
import { getPlatformProxy } from "wrangler"
import type { FileStorage } from "./file-storage"
import { createMemoryStorage } from "./adapters/memory"
import { createR2Storage } from "./adapters/r2"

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

  it("lists objects under a prefix, page by page", async () => {
    const storage = await create()
    const before = Date.now() - 60_000
    for (const key of ["list/a", "list/b", "list/c", "other/d"]) {
      await storage.put(key, Uint8Array.from([1]), "image/gif")
    }

    const keys: string[] = []
    let cursor: string | undefined
    do {
      const page = await storage.list({ prefix: "list/", cursor })
      for (const object of page.objects) {
        keys.push(object.key)
        expect(object.uploadedAt.getTime()).toBeGreaterThan(before)
      }
      cursor = page.cursor
    } while (cursor)

    expect(keys.sort()).toEqual(["list/a", "list/b", "list/c"])
  })
})
