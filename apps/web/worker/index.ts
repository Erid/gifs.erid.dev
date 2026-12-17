// The web app's Cloudflare Worker. Static assets are served directly; Cloudflare calls this
// script only for /s/* (`run_worker_first` in wrangler.jsonc), and it is the only code here that
// knows about Cloudflare.
import { renderSharePage, shareTokenFrom } from "../src/features/share/render-share-page"

type Fetcher = { fetch: typeof fetch }

type Env = {
  /** The built app: index.html, scripts, styles and fonts. */
  ASSETS: Fetcher
  /**
   * The API Worker, bound in production. Workers on the same zone can't reach each other with a
   * plain fetch. Locally the API runs separately and is reached over HTTP at VITE_API_URL.
   */
  API?: Fetcher
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const token =
      request.method === "GET" || request.method === "HEAD" ? shareTokenFrom(url.pathname) : null
    if (!token) return env.ASSETS.fetch(request)

    // The API rate-limits share links per visitor, by this header. Through the binding it arrives
    // as sent; visitors can't set it themselves, as Cloudflare overwrites it at the edge.
    const visitor = request.headers.get("cf-connecting-ip")
    return renderSharePage(url, token, {
      fetchApi: (input, init) => {
        const apiRequest = new Request(input, init)
        if (visitor) apiRequest.headers.set("cf-connecting-ip", visitor)
        return env.API ? env.API.fetch(apiRequest) : fetch(apiRequest)
      },
      loadTemplate: async () => (await env.ASSETS.fetch(new URL("/", url))).text(),
    })
  },
}
