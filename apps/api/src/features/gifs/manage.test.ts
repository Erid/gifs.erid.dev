import { eq, sql } from "drizzle-orm"
import { describe, expect, inject, it } from "vitest"
import { makeGif } from "../../../test/gif-fixtures"
import { createTestApp, request, signUp, uploadGif, type GifItem } from "../../../test/helpers"
import { createDb } from "../../db/client"
import { createMemoryRateLimiter } from "../../rate-limit/adapters/memory"
import type { FileStorage } from "../../storage/file-storage"
import { createMemoryStorage } from "../../storage/adapters/memory"
import { gifs } from "../../db/gifs-schema"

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

describe("paging", () => {
  it("returns every GIF once, newest first, across pages", async () => {
    const { cookie } = await signUp(app)
    for (let n = 1; n <= 7; n++) await addGif(cookie, `${n}.gif`, [])

    const pages = await allPages(cookie, "limit=3")
    expect(pages.map((page) => page.length)).toEqual([3, 3, 1])
    expect(pages.flat()).toEqual(await listIds(cookie))
  })

  it("keeps GIFs created in the same millisecond or at the same instant", async () => {
    const { cookie } = await signUp(app)
    // All within one millisecond, two of them identical: a millisecond cursor would skip some.
    const times = ["123100", "123401", "123456", "123456", "123499"]
    for (const time of times) {
      const gif = await addGif(cookie, `${time}.gif`, [])
      await setCreatedAt(gif.id, `2026-01-01 00:00:00.${time}+00`)
    }

    const ids = (await allPages(cookie, "limit=1")).flat()
    expect(ids).toHaveLength(5)
    expect(ids).toEqual(await listIds(cookie))
  })

  it("pages through search results", async () => {
    const { cookie } = await signUp(app)
    for (let n = 1; n <= 4; n++) await addGif(cookie, `cat ${n}.gif`, [])
    await addGif(cookie, "dog.gif", [])

    const pages = await allPages(cookie, "limit=2&search=cat")
    expect(pages.map((page) => page.length)).toEqual([2, 2])
  })

  it("only lists the caller's GIFs, whatever cursor they send", async () => {
    const owner = await signUp(app)
    const other = await signUp(app)
    for (let n = 1; n <= 3; n++) await addGif(owner.cookie, `${n}.gif`, [])
    const first = await listPage(owner.cookie, "limit=1")

    const page = await listPage(other.cookie, `cursor=${encodeURIComponent(first.nextCursor!)}`)
    expect(page.items).toEqual([])
  })

  it("rejects a malformed cursor and an out-of-range limit", async () => {
    const { cookie } = await signUp(app)
    const tampered = btoa(JSON.stringify({ createdAt: "yesterday", id: crypto.randomUUID() }))
    for (const query of ["cursor=nope", `cursor=${encodeURIComponent(tampered)}`]) {
      const response = await request(app, `/gifs?${query}`, { headers: { cookie } })
      expect(response.status).toBe(400)
      expect(await response.json()).toMatchObject({ error: { code: "INVALID_CURSOR" } })
    }
    for (const limit of [0, 101, 1.5]) {
      const response = await request(app, `/gifs?limit=${limit}`, { headers: { cookie } })
      expect(response.status).toBe(400)
    }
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

type GifPage = { items: GifItem[]; nextCursor: string | null }

async function listPage(cookie: string, query: string): Promise<GifPage> {
  const response = await request(app, `/gifs?${query}`, { headers: { cookie } })
  expect(response.status).toBe(200)
  return (await response.json()) as GifPage
}

/** Follows `nextCursor` to the end; returns the IDs of each page. */
async function allPages(cookie: string, query: string): Promise<string[][]> {
  const pages: string[][] = []
  let cursor: string | null = null
  do {
    const after: string = cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""
    const page = await listPage(cookie, query + after)
    pages.push(page.items.map((item) => item.id))
    cursor = page.nextCursor
  } while (cursor)
  return pages
}

async function listIds(cookie: string): Promise<string[]> {
  return (await listPage(cookie, "limit=100")).items.map((item) => item.id)
}

/** Sets an upload time directly, to test ties the clock rarely makes. */
async function setCreatedAt(id: string, time: string) {
  const { db, close } = createDb(inject("databaseUrl"))
  try {
    await db
      .update(gifs)
      .set({ createdAt: sql`${time}::timestamptz` })
      .where(eq(gifs.id, id))
  } finally {
    await close()
  }
}

function patch(cookie: string, id: string, body: object) {
  return request(app, `/gifs/${id}`, {
    method: "PATCH",
    body: JSON.stringify(body),
    headers: { cookie },
  })
}
