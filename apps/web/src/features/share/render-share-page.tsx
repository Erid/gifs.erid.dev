import { dehydrate } from "@tanstack/react-query"
import type { AppType } from "api/app-type"
import { hc } from "hono/client"
import { renderToString } from "react-dom/server"
import { StaticRouter } from "react-router"
import { ApiError } from "../../api/client"
import { AppProviders, createQueryClient } from "../../app"
import { apiUrl } from "../../config"
import { AppRoutes } from "../../routes"
import { sharedGifQuery, type SharedGif } from "./use-shared-gif"

export type SharePageDeps = {
  /** Sends a request to the API. The Worker forwards the visitor's address for rate limiting. */
  fetchApi: typeof fetch
  /** The app's built index.html, which links its scripts and styles. */
  loadTemplate: () => Promise<string>
}

/** The token in a share page's path (`/s/<token>`), or null for any other path. */
export function shareTokenFrom(pathname: string): string | null {
  return /^\/s\/([^/]+)\/?$/.exec(pathname)?.[1] ?? null
}

/**
 * Renders the share page on the server, so link previews and the first paint need no script. The
 * markup is the same React tree the browser builds; the data goes along with it, so the browser
 * takes over (hydrates) without fetching again. A dead link gets the same page with a 404.
 */
export async function renderSharePage(url: URL, token: string, deps: SharePageDeps) {
  const queryClient = createQueryClient()
  const client = hc<AppType>(apiUrl, { fetch: deps.fetchApi })
  let gif: SharedGif | null
  try {
    gif = await queryClient.fetchQuery(sharedGifQuery(token, client))
  } catch (error) {
    // Rate limited or the API is down: send the plain app, which fetches the GIF itself and
    // explains the failure with a way to try again.
    const template = await deps.loadTemplate()
    return htmlResponse(template, failureStatus(error), retryAfter(error))
  }

  const markup = renderToString(
    <AppProviders queryClient={queryClient}>
      <StaticRouter location={url.pathname}>
        <AppRoutes />
      </StaticRouter>
    </AppProviders>,
  )
  const page = fillTemplate(await deps.loadTemplate(), {
    head: gif ? previewTags(gif, url) : deadLinkTags(),
    markup,
    state: JSON.stringify(dehydrate(queryClient)),
  })
  return htmlResponse(page, gif ? 200 : 404)
}

function failureStatus(error: unknown): number {
  if (error instanceof ApiError && (error.status === 429 || error.status === 503)) {
    return error.status
  }
  return 502
}

function retryAfter(error: unknown): number | undefined {
  return error instanceof ApiError ? error.retryAfterSeconds : undefined
}

/** Title, description and Open Graph tags, so chat apps show the GIF in their link preview. */
function previewTags(gif: SharedGif, url: URL): string {
  const pageUrl = `${url.origin}${url.pathname}`
  const description = gif.tags.join(" · ")
  const tags: [string, string, string | number | null][] = [
    ["property", "og:site_name", "GIF Share"],
    ["property", "og:type", "website"],
    ["property", "og:title", gif.name],
    ["property", "og:url", pageUrl],
    ["property", "og:image", gif.imageUrl],
    ["property", "og:image:type", "image/gif"],
    ["property", "og:image:width", gif.width],
    ["property", "og:image:height", gif.height],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "description", description || null],
    ["property", "og:description", description || null],
  ]
  return [
    `<title>${escapeHtml(gif.name)} · GIF Share</title>`,
    ...privacyTags(),
    ...tags.flatMap(([kind, key, content]) =>
      content === null ? [] : [`<meta ${kind}="${key}" content="${escapeHtml(content)}" />`],
    ),
  ].join("\n    ")
}

function deadLinkTags(): string {
  return ["<title>Link not available · GIF Share</title>", ...privacyTags()].join("\n    ")
}

/** Shared GIFs stay out of search results, and the token never leaves in a Referer. */
function privacyTags(): string[] {
  return [
    '<meta name="robots" content="noindex" />',
    '<meta name="referrer" content="no-referrer" />',
  ]
}

/**
 * Puts the head tags, markup and data into index.html. Replacer functions, because a string
 * replacement would read `$&` and friends in a GIF's name as patterns.
 */
function fillTemplate(template: string, page: { head: string; markup: string; state: string }) {
  const title = /<title>[^<]*<\/title>/
  const root = '<div id="root"></div>'
  if (!title.test(template) || !template.includes(root)) {
    throw new Error("index.html no longer has the <title> and empty #root the share page fills.")
  }
  // `<` escaped, so a name containing `</script>` can't end the data block.
  const state = page.state.replaceAll("<", "\\u003c")
  return template
    .replace(title, () => page.head)
    .replace(
      root,
      () =>
        `<div id="root">${page.markup}</div>\n    <script type="application/json" id="ssr-state">${state}</script>`,
    )
}

function escapeHtml(value: string | number): string {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

/**
 * The page with locked-down headers. Scripts may come only from the app itself or be the inline
 * ones in index.html (the theme script), allowed by hash; images also from the API, which serves
 * the GIF. `no-store`, because the GIF can be renamed or unshared at any moment.
 */
async function htmlResponse(html: string, status: number, retryAfterSeconds?: number) {
  const apiOrigin = new URL(apiUrl).origin
  const scriptHashes = await inlineScriptHashes(html)
  const policy = [
    "default-src 'self'",
    `script-src 'self' ${scriptHashes.join(" ")}`,
    // Components set inline `style` attributes (sizes, toast colours).
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' ${apiOrigin}`,
    // Vite's dev server reloads over a WebSocket on the page's own host.
    `connect-src 'self' ${apiOrigin}${import.meta.env.DEV ? " ws:" : ""}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join("; ")
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": policy,
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...(retryAfterSeconds !== undefined && { "Retry-After": String(retryAfterSeconds) }),
    },
  })
}

/** CSP hashes of the inline scripts in the page, other than the JSON data block. */
async function inlineScriptHashes(html: string): Promise<string[]> {
  const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)]
  const code = scripts.filter(([, attributes]) => !attributes?.includes("application/json"))
  return Promise.all(
    code.map(async ([, , body = ""]) => {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body))
      return `'sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}'`
    }),
  )
}
