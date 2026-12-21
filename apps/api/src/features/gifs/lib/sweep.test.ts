import { describe, expect, it } from "vitest"
import { inject } from "vitest"
import { createDb } from "../../../db/client"
import { createMemoryStorage } from "../../../storage/adapters/memory"
import { createGifRepository } from "./repository"
import { SWEEP_GRACE_MS, sweepOrphanedObjects } from "./sweep"
import { createTestApp, signUp, uploadGif } from "../../../../test/helpers"
import { makeGif } from "../../../../test/gif-fixtures"

describe("orphan sweep", () => {
  it("deletes old objects without a row and keeps everything else", async () => {
    let clock = new Date("2026-01-01T00:00:00Z")
    // Small pages, so the sweep has to follow the cursor.
    const storage = createMemoryStorage({ now: () => clock, pageSize: 2 })
    const app = createTestApp(storage)
    const { cookie } = await signUp(app)

    await uploadGif(app, cookie, makeGif(), "kept.gif")
    await storage.put("gifs/old-orphan-1", Uint8Array.from([1]), "image/gif")
    await storage.put("gifs/old-orphan-2", Uint8Array.from([1]), "image/gif")
    await storage.put("other/not-a-gif", Uint8Array.from([1]), "text/plain")
    clock = new Date(clock.getTime() + SWEEP_GRACE_MS + 1)
    await storage.put("gifs/upload-in-progress", Uint8Array.from([1]), "image/gif")

    const { db, close } = createDb(inject("databaseUrl"))
    try {
      const result = await sweepOrphanedObjects({
        repository: createGifRepository(db),
        storage,
        now: clock,
      })
      expect(result).toEqual({ checked: 4, deleted: 2 })
    } finally {
      await close()
    }

    const remaining = [...storage.objects.keys()].sort()
    expect(remaining).toHaveLength(3)
    expect(remaining).toContain("gifs/upload-in-progress")
    expect(remaining).toContain("other/not-a-gif")
    expect(remaining).not.toContain("gifs/old-orphan-1")
  })
})
