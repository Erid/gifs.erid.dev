// @vitest-environment node
// The Worker renders in a server runtime: no DOM, no window.
import { createHash } from "node:crypto"
import { describe, expect, it, vi } from "vitest"
import { apiError, json } from "../../../test/api-stub"
import { renderSharePage, shareTokenFrom, type SharePageDeps } from "./render-share-page"
import type { SharedGif } from "./use-shared-gif"

vi.mock("../auth/auth-client", () => import("../../../test/auth-client-mock"))

const token = "A".repeat(43)
const url = new URL(`http://web.test/s/${token}`)
const themeScript = "document.documentElement.classList.toggle('dark', true)"
const template = `<!doctype html>
<html lang="en">
  <head>
    <title>GIF Share</title>
    <script>${themeScript}</script>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/assets/index.js"></script>
  </body>
</html>`
const sharedGif: SharedGif = {
  name: "party",
  tags: ["fun", "loop"],
  width: 480,
  height: 270,
  imageUrl: `http://api.test/s/${token}/image.gif`,
  downloadUrl: `http://api.test/s/${token}/image.gif?download`,
}

describe("renderSharePage", () => {
  it("renders the GIF into the app's page, with preview tags and the data to hydrate", async () => {
    const fetchApi = vi.fn<typeof fetch>(async () => json(sharedGif))
    const response = await render(fetchApi)

    expect(response.status).toBe(200)
    const request = new Request(...(fetchApi.mock.calls[0] as Parameters<typeof fetch>))
    expect(request.url).toBe(`http://api.test/shares/${token}`)

    const page = await response.text()
    expect(page).toContain("<title>party · GIF Share</title>")
    expect(page).not.toContain("<title>GIF Share</title>")
    expect(page).toContain('<meta property="og:title" content="party" />')
    expect(page).toContain(`<meta property="og:url" content="${url}" />`)
    expect(page).toContain(`<meta property="og:image" content="${sharedGif.imageUrl}" />`)
    expect(page).toContain('<meta property="og:image:width" content="480" />')
    expect(page).toContain('<meta name="description" content="fun · loop" />')
    expect(page).toContain('<meta name="robots" content="noindex" />')
    expect(page).toMatch(/<div id="root">.*<h1[^>]*>party<\/h1>.*<\/div>/s)
    expect(page).toContain('<script type="application/json" id="ssr-state">')
    expect(page).toContain('<script type="module" src="/assets/index.js"></script>')
  })

  it("leaves out the description and size when there are none", async () => {
    const response = await render(async () => json({ ...sharedGif, tags: [], width: null }))
    const page = await response.text()
    expect(page).not.toContain('name="description"')
    expect(page).not.toContain("og:image:width")
  })

  it("escapes the GIF's name, which the owner chose, everywhere it appears", async () => {
    const name = `"></script><script>alert(1)</script> $& $'`
    const page = await (await render(async () => json({ ...sharedGif, name }))).text()

    expect(page).not.toContain("<script>alert(1)")
    expect(page).toContain(
      "<title>&quot;&gt;&lt;/script&gt;&lt;script&gt;alert(1)&lt;/script&gt; $&amp; $&#39; · GIF Share</title>",
    )
    expect(page).toContain(
      'content="&quot;&gt;&lt;/script&gt;&lt;script&gt;alert(1)&lt;/script&gt; $&amp; $&#39;"',
    )
    // In the data block, `<` is escaped so the name can't close the script element.
    const state = /<script type="application\/json" id="ssr-state">(.*?)<\/script>/s.exec(page)
    expect(state?.[1]).toContain("\\u003c/script>")
    expect(JSON.parse(state?.[1] ?? "").queries[0].state.data.name).toBe(name)
  })

  it("sends locked-down headers, allowing the inline theme script by its hash", async () => {
    const response = await render(async () => json(sharedGif))
    const hash = createHash("sha256").update(themeScript).digest("base64")

    const policy = response.headers.get("content-security-policy")
    expect(policy).toContain(`script-src 'self' 'sha256-${hash}'`)
    expect(policy).toContain("img-src 'self' http://api.test")
    expect(policy).toContain("frame-ancestors 'none'")
    expect(policy).not.toContain("unsafe-eval")
    expect(response.headers.get("referrer-policy")).toBe("no-referrer")
    expect(response.headers.get("x-robots-tag")).toBe("noindex")
    expect(response.headers.get("cache-control")).toBe("no-store")
    expect(response.headers.get("content-type")).toBe("text/html; charset=utf-8")
  })

  it("renders the dead-link page with a 404 for an unknown or revoked link", async () => {
    const response = await render(async () => apiError(404, "NOT_FOUND", "Gone."))

    expect(response.status).toBe(404)
    const page = await response.text()
    expect(page).toContain("<title>Link not available · GIF Share</title>")
    expect(page).toContain("This link doesn’t work anymore")
    expect(page).not.toContain("og:image")
  })

  it("sends the plain app when rate limited, keeping the status and Retry-After", async () => {
    const response = await render(
      async () =>
        new Response(JSON.stringify({ error: { code: "RATE_LIMITED", message: "Slow." } }), {
          status: 429,
          headers: { "content-type": "application/json", "retry-after": "60" },
        }),
    )

    expect(response.status).toBe(429)
    expect(response.headers.get("retry-after")).toBe("60")
    const page = await response.text()
    expect(page).toBe(template)
    expect(response.headers.get("content-security-policy")).toContain("script-src 'self'")
  })

  it("answers 502 with the plain app when the API can't be reached", async () => {
    const response = await render(async () => {
      throw new TypeError("fetch failed")
    })
    expect(response.status).toBe(502)
    expect(await response.text()).toBe(template)
  })

  it("refuses a template it can't fill, instead of serving a broken page", async () => {
    await expect(
      renderSharePage(url, token, {
        fetchApi: async () => json(sharedGif),
        loadTemplate: async () => "<html><body><main></main></body></html>",
      }),
    ).rejects.toThrow(/index\.html/)
  })
})

describe("shareTokenFrom", () => {
  it("reads the token from a share page's path only", () => {
    expect(shareTokenFrom(`/s/${token}`)).toBe(token)
    expect(shareTokenFrom(`/s/${token}/`)).toBe(token)
    expect(shareTokenFrom(`/s/${token}/image.gif`)).toBeNull()
    expect(shareTokenFrom("/s/")).toBeNull()
    expect(shareTokenFrom("/settings")).toBeNull()
  })
})

function render(fetchApi: SharePageDeps["fetchApi"]) {
  return renderSharePage(url, token, { fetchApi, loadTemplate: async () => template })
}
