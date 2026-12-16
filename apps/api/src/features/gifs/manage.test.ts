import { describe, expect, it } from "vitest"
import { makeGif } from "../../../test/gif-fixtures"
import { createTestApp, request, signUp, uploadGif, type GifItem } from "../../../test/helpers"
import { createMemoryRateLimiter } from "../../rate-limit/memory-rate-limiter"
import type { FileStorage } from "../../storage/file-storage"
import { createMemoryStorage } from "../../storage/memory-storage"

const app = createTestApp()

describe("search", () => {
  it("matches part of a name or of any single tag, ignoring case", async () => {
    const { cookie } = await signUp(app)
    const cat = await addGif(cookie, "Happy Cat.gif", ["Animals"])
    const dog = await addGif(cookie, "dog.gif", ["funny", "pets"])
    await addGif(cookie, "sunset.gif", [])

    expect(await search(cookie, "cat")).toEqual([cat.id])
    expect(await search(cookie, "ANIM")).toEqual([cat.id])
    expect(await search(cookie, "unn")).toEqual([dog.id])
    expect(await search(cookie, "zebra")).toEqual([])
  })

  it("does not match across two tags", async () => {
    const { cookie } = await signUp(app)
    await addGif(cookie, "a.gif", ["ab", "cd"])
    expect(await search(cookie, "bc")).toEqual([])
  })

  it("treats percent and underscore literally", async () => {
    const { cookie } = await signUp(app)
    const percent = await addGif(cookie, "100% done.gif", [])
    const underscore = await addGif(cookie, "snake_case.gif", [])
    await addGif(cookie, "plain.gif", [])

    expect(await search(cookie, "%")).toEqual([percent.id])
    expect(await search(cookie, "_")).toEqual([underscore.id])
  })

  it("lists everything for an empty or blank search", async () => {
    const { cookie } = await signUp(app)
    await addGif(cookie, "a.gif", [])
    await addGif(cookie, "b.gif", [])
    expect(await search(cookie, "")).toHaveLength(2)
    expect(await search(cookie, "   ")).toHaveLength(2)
  })

  it("rejects search text over 100 characters", async () => {
    const { cookie } = await signUp(app)
    const response = await request(app, `/gifs?search=${"a".repeat(101)}`, { headers: { cookie } })
    expect(response.status).toBe(400)
  })
})

describe("one GIF", () => {
  it("returns the owner's GIF and 404 for anyone else", async () => {
    const owner = await signUp(app)
    const other = await signUp(app)
    const gif = await addGif(owner.cookie, "mine.gif", [])

    const mine = await request(app, `/gifs/${gif.id}`, { headers: { cookie: owner.cookie } })
    expect(await mine.json()).toEqual(gif)

    const theirs = await request(app, `/gifs/${gif.id}`, { headers: { cookie: other.cookie } })
    expect(theirs.status).toBe(404)
  })
})

describe("editing", () => {
  it("changes only the fields sent", async () => {
    const { cookie } = await signUp(app)
    const gif = await addGif(cookie, "old.gif", ["keep"])

    const renamed = await patch(cookie, gif.id, { name: "  New name  " })
    expect(renamed.status).toBe(200)
    expect(await renamed.json()).toMatchObject({ name: "New name", tags: ["keep"] })

    const retagged = await patch(cookie, gif.id, { tags: [" a ", "", "B", "b", "a"] })
    expect(await retagged.json()).toMatchObject({ name: "New name", tags: ["a", "B"] })
  })

  it("clears tags with an empty array", async () => {
    const { cookie } = await signUp(app)
    const gif = await addGif(cookie, "a.gif", ["last"])
    const response = await patch(cookie, gif.id, { tags: [] })
    expect(await response.json()).toMatchObject({ tags: [] })
  })

  it.each([
    ["a blank name", { name: "   " }],
    ["a name over 255 characters", { name: "x".repeat(256) }],
    ["a tag over 50 characters", { tags: ["x".repeat(51)] }],
    ["more than 20 tags", { tags: Array.from({ length: 21 }, (_, i) => `t${i}`) }],
    ["an unknown field", { name: "ok", owner: "someone-else" }],
    ["no fields", {}],
  ])("rejects %s with 400", async (_, body) => {
    const { cookie } = await signUp(app)
    const gif = await addGif(cookie, "a.gif", [])
    const response = await patch(cookie, gif.id, body)
    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ error: { code: "INVALID_REQUEST" } })
  })

  it("accepts 20 tags once duplicates are removed", async () => {
    const { cookie } = await signUp(app)
    const gif = await addGif(cookie, "a.gif", [])
    const tags = [...Array.from({ length: 20 }, (_, i) => `t${i}`), "T0", " "]
    const response = await patch(cookie, gif.id, { tags })
    expect(response.status).toBe(200)
  })

  it("returns 404 when editing someone else's GIF, and leaves it unchanged", async () => {
    const owner = await signUp(app)
    const other = await signUp(app)
    const gif = await addGif(owner.cookie, "mine.gif", [])

    expect((await patch(other.cookie, gif.id, { name: "stolen" })).status).toBe(404)
    const after = await request(app, `/gifs/${gif.id}`, { headers: { cookie: owner.cookie } })
    expect(await after.json()).toMatchObject({ name: "mine.gif" })
  })
})

describe("deleting", () => {
  it("removes the GIF and its stored object", async () => {
    const storage = createMemoryStorage()
    const localApp = createTestApp(storage)
    const { cookie } = await signUp(localApp)
    const gif = (await (await uploadGif(localApp, cookie, makeGif(), "a.gif")).json()) as GifItem

    const response = await request(localApp, `/gifs/${gif.id}`, {
      method: "DELETE",
      headers: { cookie },
    })
    expect(response.status).toBe(204)
    expect(storage.objects.size).toBe(0)
    const after = await request(localApp, `/gifs/${gif.id}`, { headers: { cookie } })
    expect(after.status).toBe(404)
  })

  it("still deletes the GIF when storage fails, leaving the object for the sweep", async () => {
    const memory = createMemoryStorage()
    const failingDelete: FileStorage = {
      ...memory,
      delete: () => Promise.reject(new Error("storage down")),
    }
    const localApp = createTestApp(failingDelete)
    const { cookie } = await signUp(localApp)
    const gif = (await (await uploadGif(localApp, cookie, makeGif(), "a.gif")).json()) as GifItem

    const response = await request(localApp, `/gifs/${gif.id}`, {
      method: "DELETE",
      headers: { cookie },
    })
    expect(response.status).toBe(204)
    expect(memory.objects.size).toBe(1)
    const after = await request(localApp, `/gifs/${gif.id}`, { headers: { cookie } })
    expect(after.status).toBe(404)
  })

  it("returns 404 when deleting someone else's GIF, and keeps it", async () => {
    const owner = await signUp(app)
    const other = await signUp(app)
    const gif = await addGif(owner.cookie, "mine.gif", [])

    const response = await request(app, `/gifs/${gif.id}`, {
      method: "DELETE",
      headers: { cookie: other.cookie },
    })
    expect(response.status).toBe(404)
    const after = await request(app, `/gifs/${gif.id}`, { headers: { cookie: owner.cookie } })
    expect(after.status).toBe(200)
  })
})

describe("upload rate limit", () => {
  it("returns 429 with Retry-After once a user is over the limit", async () => {
    const limitedApp = createTestApp(undefined, { uploads: createMemoryRateLimiter({ limit: 2 }) })
    const { cookie } = await signUp(limitedApp)

    for (let i = 0; i < 2; i++) {
      expect((await uploadGif(limitedApp, cookie, makeGif(), "a.gif")).status).toBe(201)
    }
    const refused = await uploadGif(limitedApp, cookie, makeGif(), "a.gif")
    expect(refused.status).toBe(429)
    expect(refused.headers.get("retry-after")).toBe("60")
    // The web app reads it cross-origin to say how long to wait.
    expect(refused.headers.get("access-control-expose-headers")).toMatch(/\bRetry-After\b/i)
    expect(await refused.json()).toMatchObject({ error: { code: "RATE_LIMITED" } })

    // Limits are per user.
    const other = await signUp(limitedApp)
    expect((await uploadGif(limitedApp, other.cookie, makeGif(), "a.gif")).status).toBe(201)
  })
})

async function addGif(cookie: string, name: string, tags: string[]): Promise<GifItem> {
  const uploaded = (await (await uploadGif(app, cookie, makeGif(), name)).json()) as GifItem
  if (tags.length === 0) return uploaded
  return (await (await patch(cookie, uploaded.id, { tags })).json()) as GifItem
}

async function search(cookie: string, text: string): Promise<string[]> {
  const response = await request(app, `/gifs?search=${encodeURIComponent(text)}`, {
    headers: { cookie },
  })
  const { items } = (await response.json()) as { items: GifItem[] }
  return items.map((item) => item.id)
}

function patch(cookie: string, id: string, body: object) {
  return request(app, `/gifs/${id}`, {
    method: "PATCH",
    body: JSON.stringify(body),
    headers: { cookie },
  })
}
