import { createRoute, z } from "@hono/zod-openapi"
import { errorResponse } from "../../http/errors"
import { rateLimit } from "../../rate-limit/middleware"

// What the anonymous share-link routes accept and return. The handlers live in routes.ts.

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

const tokenParams = z.object({
  token: z.string().openapi({ param: { name: "token", in: "path" } }),
})

const perClientAddress = rateLimit(
  "publicLinks",
  (c) => c.req.header("cf-connecting-ip") ?? "unknown",
)

export const sharedGifRoute = createRoute({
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
    404: errorResponse("Unknown, revoked or deleted link"),
    429: errorResponse("Too many requests; see Retry-After"),
  },
})

export const sharedImageRoute = createRoute({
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
    404: errorResponse("Unknown, revoked or deleted link"),
    429: errorResponse("Too many requests; see Retry-After"),
  },
})
