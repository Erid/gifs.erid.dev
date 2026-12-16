import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi"
import type { Context } from "hono"
import type { AppEnv } from "../../http/app-env"
import { AppError, errorSchema, validationHook } from "../../http/errors"
import { rateLimit } from "../../http/rate-limit"
import { createGifRepository } from "../gifs/repository"
import { serveGif } from "../gifs/serve-gif"
import { isShareToken, shareImageUrl, shareUrl } from "../gifs/share-token"
import { deadLinkPage, SHARE_PAGE_HEADERS, sharePage } from "./share-page"

const tokenParams = z.object({
  token: z.string().openapi({ param: { name: "token", in: "path" } }),
})
const perClientAddress = rateLimit(
  "publicLinks",
  (c) => c.req.header("cf-connecting-ip") ?? "unknown",
)
const htmlPage = (description: string) => ({
  description,
  content: { "text/html": { schema: z.string() } },
})
const tooManyRequests = {
  description: "Too many requests; see Retry-After",
  content: { "application/json": { schema: errorSchema } },
}

const sharePageRoute = createRoute({
  method: "get",
  path: "/s/{token}",
  summary: "Open a share link",
  description:
    "Anonymous. An HTML page showing the GIF, with Open Graph tags for link previews. No script.",
  middleware: [perClientAddress],
  request: { params: tokenParams },
  responses: {
    200: htmlPage("The share page"),
    404: htmlPage("Unknown, revoked or deleted link"),
    429: tooManyRequests,
  },
})

const sharedImageRoute = createRoute({
  method: "get",
  path: "/s/{token}/image.gif",
  summary: "Get a shared GIF's bytes",
  description: "Anonymous. Works while the GIF exists and is shared; otherwise 404.",
  middleware: [perClientAddress],
  request: { params: tokenParams },
  responses: {
    200: {
      description: "The GIF bytes",
      content: { "image/gif": { schema: z.string().openapi({ format: "binary" }) } },
    },
    404: {
      description: "Unknown, revoked or deleted link",
      content: { "application/json": { schema: errorSchema } },
    },
    429: tooManyRequests,
  },
})

/**
 * Public share links. Each request resolves the token against live metadata, so edits keep the
 * link working and deletion or "stop sharing" breaks it at once. Never log the token.
 */
export const shareRoutes = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })
  .openapi(sharePageRoute, async (c) => {
    const { token } = c.req.valid("param")
    const gif = await findShared(c, token)
    const { publicOrigin, webOrigin } = c.var.config
    if (!gif) return c.html(deadLinkPage(webOrigin), 404, SHARE_PAGE_HEADERS)

    const page = sharePage(
      {
        name: gif.name,
        tags: gif.tags,
        width: gif.width,
        height: gif.height,
        pageUrl: shareUrl(publicOrigin, token),
        imageUrl: shareImageUrl(publicOrigin, token),
      },
      webOrigin,
    )
    return c.html(page, 200, SHARE_PAGE_HEADERS)
  })
  .openapi(sharedImageRoute, async (c) => {
    const { token } = c.req.valid("param")
    const gif = await findShared(c, token)
    const response = gif && (await serveGif(c, gif.storageKey, "no-store"))
    if (!response) throw new AppError(404, "NOT_FOUND", "This link doesn't work anymore.")
    return response
  })

/** The shared GIF behind `token`, or null. Malformed tokens never reach the database. */
function findShared(c: Context<AppEnv>, token: string) {
  return isShareToken(token) ? createGifRepository(c.var.db).findByShareToken(token) : null
}
