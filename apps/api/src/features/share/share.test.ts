import { describe, expect, it } from "vitest"
import { makeGif } from "../../../test/gif-fixtures"
import { createTestApp, request, signUp, uploadGif, type GifItem } from "../../../test/helpers"
import { createMemoryRateLimiter } from "../../rate-limit/memory-rate-limiter"

const app = createTestApp()
const unknownToken = "A".repeat(43)

describe("share links", () => {
  it("keeps an unshared GIF private", async () => {
    const { cookie } = await signUp(app)
    const gif = await addGif(cookie)

    expect(gif.isShared).toBe(false)
    expect((await open(`/shares/${unknownToken}`)).status).toBe(404)
    expect((await open(`/gifs/${gif.id}/content`)).status).toBe(401)
  })

  it("links to the web app and describes the GIF there, with an absolute image URL", async () => {
    const { cookie } = await signUp(app)
    const gif = (await (
      await uploadGif(app, cookie, makeGif({ width: 6, height: 3 }), "wide.gif")
    ).json()) as GifItem
    const url = await share(cookie, gif.id)
    expect(url).toMatch(/^http:\/\/localhost:5173\/s\/[A-Za-z0-9_-]{43}$/)

    const response = await open(`/shares/${tokenOf(url)}`)
    expect(response.status).toBe(200)
    expect(response.headers.get("cache-control")).toBe("no-store")
    expect(await response.json()).toEqual({
      name: "wide.gif",
      tags: [],
      width: 6,
      height: 3,
      imageUrl: `http://localhost:8787/s/${tokenOf(url)}/image.gif`,
      downloadUrl: `http://localhost:8787/s/${tokenOf(url)}/image.gif?download`,
    })
  })

  it("serves the shared GIF's bytes anonymously with safe headers", async () => {
    const { cookie } = await signUp(app)
    const bytes = makeGif({ frames: 2 })
    const gif = (await (await uploadGif(app, cookie, bytes, "a.gif")).json()) as GifItem
    const url = await share(cookie, gif.id)

    const response = await open(`/s/${tokenOf(url)}/image.gif`)
    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toBe("image/gif")
    expect(response.headers.get("cache-control")).toBe("no-store")
    expect(response.headers.get("x-content-type-options")).toBe("nosniff")
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes)

    const item = await request(app, `/gifs/${gif.id}`, { headers: { cookie } })
    expect(await item.json()).toMatchObject({ isShared: true })
  })

  it("sends the GIF as a file named after it on request, with any name made safe", async () => {
    const { cookie } = await signUp(app)
    const gif = await addGif(cookie)
    const token = tokenOf(await share(cookie, gif.id))
    expect((await open(`/s/${token}/image.gif`)).headers.get("content-disposition")).toBeNull()

    const named = async (name: string) => {
      await request(app, `/gifs/${gif.id}`, {
        method: "PATCH",
        body: JSON.stringify({ name }),
        headers: { cookie },
      })
      const response = await open(`/s/${token}/image.gif?download`)
      expect(response.status).toBe(200)
      return response.headers.get("content-disposition")
    }

    expect(await named("party.GIF")).toBe(
      `attachment; filename="party.GIF"; filename*=UTF-8''party.GIF`,
    )
    expect(await named(`Café "fun"\\(1)`)).toBe(
      `attachment; filename="Caf_ _fun__(1).gif"; filename*=UTF-8''Caf%C3%A9%20%22fun%22%5C%281%29.gif`,
    )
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

    const shared = await (await open(`/shares/${tokenOf(url)}`)).json()
    expect(shared).toMatchObject({ name: "renamed", tags: ["new"] })
    expect(await share(cookie, gif.id)).toBe(url)
  })

  it("stops working after sharing stops, and sharing again gives a new URL", async () => {
    const { cookie } = await signUp(app)
    const gif = await addGif(cookie)
    const first = tokenOf(await share(cookie, gif.id))

    const stop = await request(app, `/gifs/${gif.id}/share-link`, {
      method: "DELETE",
      headers: { cookie },
    })
    expect(stop.status).toBe(204)
    expect((await open(`/shares/${first}`)).status).toBe(404)
    expect((await open(`/s/${first}/image.gif`)).status).toBe(404)

    const second = tokenOf(await share(cookie, gif.id))
    expect(second).not.toBe(first)
    expect((await open(`/shares/${second}`)).status).toBe(200)
  })

  it("stops working as soon as the GIF is deleted", async () => {
    const { cookie } = await signUp(app)
    const gif = await addGif(cookie)
    const token = tokenOf(await share(cookie, gif.id))

    await request(app, `/gifs/${gif.id}`, { method: "DELETE", headers: { cookie } })

    for (const path of [`/shares/${token}`, `/s/${token}/image.gif`]) {
      const response = await open(path)
      expect(response.status).toBe(404)
      expect(await response.json()).toMatchObject({ error: { code: "NOT_FOUND" } })
    }
  })

  it("does not let another user share or stop sharing someone else's GIF", async () => {
    const owner = await signUp(app)
    const other = await signUp(app)
    const gif = await addGif(owner.cookie)
    const token = tokenOf(await share(owner.cookie, gif.id))

    for (const method of ["POST", "DELETE"]) {
      const response = await request(app, `/gifs/${gif.id}/share-link`, {
        method,
        headers: { cookie: other.cookie },
      })
      expect(response.status).toBe(404)
    }
    expect((await open(`/shares/${token}`)).status).toBe(200)
  })

  it("returns 404 for malformed tokens", async () => {
    for (const token of ["short", "x".repeat(44), `${"A".repeat(42)}!`, ".."]) {
      const encoded = encodeURIComponent(token)
      expect((await open(`/shares/${encoded}`)).status).toBe(404)
      expect((await open(`/s/${encoded}/image.gif`)).status).toBe(404)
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
    const token = tokenOf(((await shareResponse.json()) as { url: string }).url)
    const headers = { "cf-connecting-ip": "203.0.113.7" }

    // The page's data and its image share one budget per client.
    expect((await request(limitedApp, `/shares/${token}`, { headers })).status).toBe(200)
    expect((await request(limitedApp, `/s/${token}/image.gif`, { headers })).status).toBe(200)
    const refused = await request(limitedApp, `/s/${token}/image.gif`, { headers })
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

/** The token at the end of a share URL. */
function tokenOf(url: string): string {
  return new URL(url).pathname.replace(/^\/s\//, "")
}

/** An anonymous request: no cookie, no Origin, like a browser opening a pasted link. */
function open(path: string) {
  return app.request(path)
}
