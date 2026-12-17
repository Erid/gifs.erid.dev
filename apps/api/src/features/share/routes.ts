import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi"
import type { Context } from "hono"
import type { AppEnv } from "../../http/app-env"
import { AppError, errorSchema, validationHook } from "../../http/errors"
import { rateLimit } from "../../rate-limit/middleware"
import { createGifRepository } from "../gifs/repository"
import { serveGif } from "../gifs/serve-gif"
import { isShareToken, shareDownloadUrl, shareImageUrl } from "../gifs/share-token"

const tokenParams = z.object({
  token: z.string().openapi({ param: { name: "token", in: "path" } }),
})
const perClientAddress = rateLimit(
  "publicLinks",
  (c) => c.req.header("cf-connecting-ip") ?? "unknown",
)
const deadLink = {
  description: "Unknown, revoked or deleted link",
  content: { "application/json": { schema: errorSchema } },
}
const tooManyRequests = {
  description: "Too many requests; see Retry-After",
  content: { "application/json": { schema: errorSchema } },
}

const sharedGifSchema = z
  .object({
    name: z.string(),
    tags: z.array(z.string()),
    width: z.number().int().nullable(),
    height: z.number().int().nullable(),
    /** Absolute, as link previews need it. */
    imageUrl: z.url(),
    /** The image again, sent as a file named after the GIF. */
    downloadUrl: z.url(),
  })
  .openapi("SharedGif")

const sharedGifRoute = createRoute({
  method: "get",
  path: "/shares/{token}",
  summary: "Read a shared GIF",
  description:
    "Anonymous. What the web app's share page shows: the name, tags, size and the image URL.",
  middleware: [perClientAddress],
  request: { params: tokenParams },
  responses: {
    200: {
      description: "The shared GIF",
      content: { "application/json": { schema: sharedGifSchema } },
    },
    404: deadLink,
    429: tooManyRequests,
  },
})

const sharedImageRoute = createRoute({
  method: "get",
  path: "/s/{token}/image.gif",
  summary: "Get a shared GIF's bytes",
  description:
    "Anonymous. Works while the GIF exists and is shared; otherwise 404. With `?download`, sent as an attachment named after the GIF.",
  middleware: [perClientAddress],
  request: {
    params: tokenParams,
    query: z.object({
      download: z
        .string()
        .optional()
        .openapi({ description: "Present (any value) to download instead of display" }),
    }),
  },
  responses: {
    200: {
      description: "The GIF bytes",
      content: { "image/gif": { schema: z.string().openapi({ format: "binary" }) } },
    },
    404: deadLink,
    429: tooManyRequests,
  },
})

/**
 * Public share links. The web app renders the share page from `GET /shares/{token}`; this API
 * serves the image. Each request resolves the token against live metadata, so edits keep the link
 * working and deletion or "stop sharing" breaks it at once. Never log the token.
 */
export const shareRoutes = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })
  .openapi(sharedGifRoute, async (c) => {
    const { token } = c.req.valid("param")
    const gif = await findShared(c, token)
    if (!gif) throw linkNotFound()
    c.header("Cache-Control", "no-store")
    return c.json(
      {
        name: gif.name,
        tags: gif.tags,
        width: gif.width,
        height: gif.height,
        imageUrl: shareImageUrl(c.var.config.publicOrigin, token),
        downloadUrl: shareDownloadUrl(c.var.config.publicOrigin, token),
      },
      200,
    )
  })
  .openapi(sharedImageRoute, async (c) => {
    const { token } = c.req.valid("param")
    const { download } = c.req.valid("query")
    const gif = await findShared(c, token)
    const downloadAs = download === undefined ? undefined : gif?.name
    const response = gif && (await serveGif(c, gif.storageKey, "no-store", downloadAs))
    if (!response) throw linkNotFound()
    return response
  })

/** The shared GIF behind `token`, or null. Malformed tokens never reach the database. */
function findShared(c: Context<AppEnv>, token: string) {
  return isShareToken(token) ? createGifRepository(c.var.db).findByShareToken(token) : null
}

function linkNotFound() {
  return new AppError(404, "NOT_FOUND", "This link doesn't work anymore.")
}
