import pg from "pg"
import { afterAll, describe, expect, it } from "vitest"
import { inject } from "vitest"
import { makeGif, padGifTo } from "../../../test/gif-fixtures"
import { createTestApp, request, signUp } from "../../../test/helpers"
import type { FileStorage } from "../../storage/file-storage"
import { createMemoryStorage } from "../../storage/memory-storage"

const storage = createMemoryStorage()
const app = createTestApp(storage)

type TestApp = ReturnType<typeof createTestApp>
type GifItem = { id: string; name: string; tags: string[]; sizeBytes: number; createdAt: string }

describe("GIF upload and listing", () => {
  it("uploads a GIF, lists it, and serves its bytes privately", async () => {
    const { cookie } = await signUp(app)
    const gif = makeGif({ frames: 2 })

    const upload = await uploadGif(app, cookie, gif, "party.gif")
    expect(upload.status).toBe(201)
    const item = (await upload.json()) as GifItem
    expect(item).toEqual({
      id: expect.any(String),
      name: "party.gif",
      tags: [],
      sizeBytes: gif.length,
      createdAt: expect.any(String),
    })

    const list = await request(app, "/gifs", { headers: { cookie } })
    expect(await list.json()).toEqual({ items: [item] })

    const content = await request(app, `/gifs/${item.id}/content`, { headers: { cookie } })
    expect(content.status).toBe(200)
    expect(content.headers.get("content-type")).toBe("image/gif")
    expect(content.headers.get("cache-control")).toBe("private, no-store")
    expect(content.headers.get("x-content-type-options")).toBe("nosniff")
    expect(new Uint8Array(await content.arrayBuffer())).toEqual(gif)
  })

  it("never exposes storage keys or share tokens", async () => {
    const { cookie } = await signUp(app)
    const body = await (await uploadGif(app, cookie, makeGif(), "a.gif")).text()
    const list = await (await request(app, "/gifs", { headers: { cookie } })).text()
    for (const text of [body, list]) {
      expect(text).not.toContain("gifs/")
      expect(text).not.toMatch(/storageKey|shareToken/)
    }
  })

  it("lists newest first and keeps duplicate names as separate GIFs", async () => {
    const { cookie } = await signUp(app)
    const first = (await (await uploadGif(app, cookie, makeGif(), "same.gif")).json()) as GifItem
    const second = (await (await uploadGif(app, cookie, makeGif(), "same.gif")).json()) as GifItem

    const { items } = (await (await request(app, "/gifs", { headers: { cookie } })).json()) as {
      items: GifItem[]
    }
    expect(items.map((item) => item.id)).toEqual([second.id, first.id])
  })

  it("strips path components and control characters from the filename", async () => {
    const { cookie } = await signUp(app)
    const response = await uploadGif(app, cookie, makeGif(), "C:\\fakepath\\../evil\u0007 cat.gif")
    expect(((await response.json()) as GifItem).name).toBe("evil cat.gif")
  })

  it("accepts exactly 10,000,000 bytes and rejects 10,000,001", async () => {
    const { cookie } = await signUp(app)
    const atLimit = await uploadGif(app, cookie, padGifTo(makeGif(), 10_000_000), "max.gif")
    expect(atLimit.status).toBe(201)

    const overLimit = await uploadGif(app, cookie, padGifTo(makeGif(), 10_000_001), "big.gif")
    expect(overLimit.status).toBe(413)
    expect(await overLimit.json()).toMatchObject({ error: { code: "FILE_TOO_LARGE" } })
  })

  it("rejects a request body far above the limit before parsing it", async () => {
    const { cookie } = await signUp(app)
    const response = await uploadGif(app, cookie, new Uint8Array(12_000_000), "huge.gif")
    expect(response.status).toBe(413)
  })

  it.each([
    ["a text file named .gif", new TextEncoder().encode("not really a gif")],
    ["a truncated GIF", makeGif({ frames: 3 }).subarray(0, 40)],
  ])("rejects %s with 415", async (_, bytes) => {
    const { cookie } = await signUp(app)
    const response = await uploadGif(app, cookie, bytes, "fake.gif")
    expect(response.status).toBe(415)
    expect(await response.json()).toMatchObject({ error: { code: "INVALID_GIF" } })
  })

  it("requires exactly one file field", async () => {
    const { cookie } = await signUp(app)

    const none = await request(app, "/gifs", {
      method: "POST",
      body: new FormData(),
      headers: { cookie },
    })
    expect(none.status).toBe(400)

    const two = new FormData()
    two.append("file", new File([makeGif()], "a.gif"))
    two.append("file", new File([makeGif()], "b.gif"))
    const twice = await request(app, "/gifs", { method: "POST", body: two, headers: { cookie } })
    expect(twice.status).toBe(400)
  })

  it("requires a session", async () => {
    const response = await uploadGif(app, "", makeGif(), "a.gif")
    expect(response.status).toBe(401)
  })

  it("rejects uploads sent from another website", async () => {
    const { cookie } = await signUp(app)
    const response = await uploadGif(app, cookie, makeGif(), "a.gif", {
      origin: "https://evil.example",
    })
    expect(response.status).toBe(403)
  })

  it("accepts bearer-token uploads without an Origin header (non-browser clients)", async () => {
    const { token } = await signUp(app)
    const form = new FormData()
    form.append("file", new File([makeGif()], "mobile.gif"))
    const response = await app.request("/gifs", {
      method: "POST",
      body: form,
      headers: { authorization: `Bearer ${token}` },
    })
    expect(response.status).toBe(201)
  })
})

describe("owner isolation", () => {
  it("hides one user's GIFs from another", async () => {
    const owner = await signUp(app)
    const other = await signUp(app)
    const item = (await (
      await uploadGif(app, owner.cookie, makeGif(), "mine.gif")
    ).json()) as GifItem

    const list = await request(app, "/gifs", { headers: { cookie: other.cookie } })
    expect(await list.json()).toEqual({ items: [] })

    const content = await request(app, `/gifs/${item.id}/content`, {
      headers: { cookie: other.cookie },
    })
    expect(content.status).toBe(404)
  })

  it("returns 404 for an unknown id and 400 for a malformed one", async () => {
    const { cookie } = await signUp(app)
    const unknown = await request(app, `/gifs/${crypto.randomUUID()}/content`, {
      headers: { cookie },
    })
    expect(unknown.status).toBe(404)
    const malformed = await request(app, "/gifs/not-a-uuid/content", { headers: { cookie } })
    expect(malformed.status).toBe(400)
  })
})

describe("storage failures", () => {
  const db = new pg.Pool({ connectionString: inject("databaseUrl") })
  afterAll(() => db.end())

  it("returns 503 and records nothing when storage is down", async () => {
    const failing: FileStorage = {
      ...createMemoryStorage(),
      put: () => Promise.reject(new Error("R2 is down")),
    }
    const failingApp = createTestApp(failing)
    const { cookie } = await signUp(failingApp)

    const response = await uploadGif(failingApp, cookie, makeGif(), "a.gif")
    expect(response.status).toBe(503)
    expect(await response.json()).toMatchObject({ error: { code: "STORAGE_UNAVAILABLE" } })

    const list = await request(failingApp, "/gifs", { headers: { cookie } })
    expect(await list.json()).toEqual({ items: [] })
  })

  it("removes the stored object when saving the row fails", async () => {
    const memory = createMemoryStorage()
    const { cookie, email } = await signUp(app)
    // Deleting the owner while the bytes are being stored makes the row insert fail.
    const sabotaged: FileStorage = {
      ...memory,
      async put(key, bytes, contentType) {
        await memory.put(key, bytes, contentType)
        await db.query('delete from "user" where email = $1', [email])
      },
    }

    const response = await uploadGif(createTestApp(sabotaged), cookie, makeGif(), "a.gif")
    expect(response.status).toBe(500)
    expect(memory.objects.size).toBe(0)
  })
})

function uploadGif(
  app: TestApp,
  cookie: string,
  bytes: Uint8Array,
  filename: string,
  headers: Record<string, string> = {},
) {
  const form = new FormData()
  form.append("file", new File([bytes], filename, { type: "image/gif" }))
  return request(app, "/gifs", { method: "POST", body: form, headers: { cookie, ...headers } })
}
