import { describe, expect, it } from "vitest"
import { makeGif } from "../../../test/gif-fixtures"
import { createTestApp, request, signUp, uploadGif, type GifItem } from "../../../test/helpers"
import { createMemoryRateLimiter } from "../../rate-limit/memory-rate-limiter"

const app = createTestApp()

describe("share links", () => {
  it("keeps an unshared GIF private", async () => {
    const { cookie } = await signUp(app)
    const gif = await addGif(cookie)

    expect(gif.isShared).toBe(false)
    expect((await open(`/s/${"A".repeat(43)}`)).status).toBe(404)
    expect((await open(`/gifs/${gif.id}/content`)).status).toBe(401)
  })

  it("serves a shared GIF anonymously with safe headers", async () => {
    const { cookie } = await signUp(app)
    const bytes = makeGif({ frames: 2 })
    const gif = (await (await uploadGif(app, cookie, bytes, "a.gif")).json()) as GifItem

    const url = await share(cookie, gif.id)
    expect(url).toMatch(/^http:\/\/localhost:8787\/s\/[A-Za-z0-9_-]{43}$/)

    const response = await open(url)
    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toBe("image/gif")
    expect(response.headers.get("cache-control")).toBe("no-store")
    expect(response.headers.get("x-content-type-options")).toBe("nosniff")
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes)

    const item = await request(app, `/gifs/${gif.id}`, { headers: { cookie } })
    expect(await item.json()).toMatchObject({ isShared: true })
  })

  it("returns the same URL for concurrent requests", async () => {
    const { cookie } = await signUp(app)
    const gif = await addGif(cookie)
    const urls = await Promise.all(Array.from({ length: 5 }, () => share(cookie, gif.id)))
    expect(new Set(urls).size).toBe(1)
  })

  it("keeps working after the name and tags change", async () => {
    const { cookie } = await signUp(app)
    const gif = await addGif(cookie)
    const url = await share(cookie, gif.id)

    await request(app, `/gifs/${gif.id}`, {
      method: "PATCH",
      body: JSON.stringify({ name: "renamed", tags: ["new"] }),
      headers: { cookie },
    })

    expect((await open(url)).status).toBe(200)
    expect(await share(cookie, gif.id)).toBe(url)
  })

  it("stops working after sharing stops, and sharing again gives a new URL", async () => {
    const { cookie } = await signUp(app)
    const gif = await addGif(cookie)
    const first = await share(cookie, gif.id)

    const stop = await request(app, `/gifs/${gif.id}/share-link`, {
      method: "DELETE",
      headers: { cookie },
    })
    expect(stop.status).toBe(204)
    expect((await open(first)).status).toBe(404)

    const second = await share(cookie, gif.id)
    expect(second).not.toBe(first)
    expect((await open(second)).status).toBe(200)
  })

  it("stops working as soon as the GIF is deleted", async () => {
    const { cookie } = await signUp(app)
    const gif = await addGif(cookie)
    const url = await share(cookie, gif.id)

    await request(app, `/gifs/${gif.id}`, { method: "DELETE", headers: { cookie } })
    const response = await open(url)
    expect(response.status).toBe(404)
    expect(await response.json()).toMatchObject({ error: { code: "NOT_FOUND" } })
  })

  it("does not let another user share or stop sharing someone else's GIF", async () => {
    const owner = await signUp(app)
    const other = await signUp(app)
    const gif = await addGif(owner.cookie)
    const url = await share(owner.cookie, gif.id)

    for (const method of ["POST", "DELETE"]) {
      const response = await request(app, `/gifs/${gif.id}/share-link`, {
        method,
        headers: { cookie: other.cookie },
      })
      expect(response.status).toBe(404)
    }
    expect((await open(url)).status).toBe(200)
  })

  it("returns 404 for malformed tokens", async () => {
    for (const token of ["short", "x".repeat(44), `${"A".repeat(42)}!`]) {
      expect((await open(`/s/${encodeURIComponent(token)}`)).status).toBe(404)
    }
  })

  it("rate-limits anonymous requests per client address", async () => {
    const limitedApp = createTestApp(undefined, {
      publicLinks: createMemoryRateLimiter({ limit: 2 }),
    })
    const { cookie } = await signUp(limitedApp)
    const gif = (await (await uploadGif(limitedApp, cookie, makeGif(), "a.gif")).json()) as GifItem
    const shareResponse = await request(limitedApp, `/gifs/${gif.id}/share-link`, {
      method: "POST",
      headers: { cookie },
    })
    const { url } = (await shareResponse.json()) as { url: string }
    const path = new URL(url).pathname
    const headers = { "cf-connecting-ip": "203.0.113.7" }

    expect((await request(limitedApp, path, { headers })).status).toBe(200)
    expect((await request(limitedApp, path, { headers })).status).toBe(200)
    const refused = await request(limitedApp, path, { headers })
    expect(refused.status).toBe(429)
    expect(refused.headers.get("retry-after")).toBe("60")
  })
})

async function addGif(cookie: string): Promise<GifItem> {
  return (await (await uploadGif(app, cookie, makeGif(), "a.gif")).json()) as GifItem
}

async function share(cookie: string, id: string): Promise<string> {
  const response = await request(app, `/gifs/${id}/share-link`, {
    method: "POST",
    headers: { cookie },
  })
  expect(response.status).toBe(200)
  return ((await response.json()) as { url: string }).url
}

/** An anonymous request: no cookie, no Origin, like a browser opening a pasted link. */
function open(urlOrPath: string) {
  const path = urlOrPath.startsWith("http") ? new URL(urlOrPath).pathname : urlOrPath
  return app.request(path)
}
