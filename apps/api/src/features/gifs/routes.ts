import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi"
import { bodyLimit } from "hono/body-limit"
import { requireUser } from "../../auth/require-user"
import type { AppEnv } from "../../http/app-env"
import { AppError, errorBody, errorSchema, validationHook } from "../../http/errors"
import { rateLimit } from "../../rate-limit/middleware"
import { updateGifSchema } from "./metadata"
import { decodeCursor, encodeCursor } from "./list-cursor"
import { createGifRepository } from "./repository"
import type { GifRow } from "../../db/gifs-schema"
import { serveGif } from "./serve-gif"
import { createShareToken, shareUrl } from "./share-token"
import { readSingleFile, saveUploadedGif } from "./upload"
import { MAX_GIF_BYTES } from "./validate-gif"

export const gifItemSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    tags: z.array(z.string()),
    sizeBytes: z.int(),
    /** Pixel size, for laying out previews before they load. Null for older uploads. */
    width: z.int().nullable(),
    height: z.int().nullable(),
    createdAt: z.iso.datetime(),
    /** Whether a public link exists. The link itself comes only from the share-link route. */
    isShared: z.boolean(),
  })
  .openapi("Gif")

const shareLinkSchema = z.object({ url: z.url() }).openapi("ShareLink")

const errorResponse = (description: string) => ({
  description,
  content: { "application/json": { schema: errorSchema } },
})

const gifResponse = (description: string) => ({
  description,
  content: { "application/json": { schema: gifItemSchema } },
})

const idParams = z.object({ id: z.uuid().openapi({ param: { name: "id", in: "path" } }) })

const notFound = () => new AppError(404, "NOT_FOUND", "No such GIF in your library.")

const DEFAULT_PAGE_SIZE = 50
const MAX_PAGE_SIZE = 100

const gifPageSchema = z
  .object({ items: z.array(gifItemSchema), nextCursor: z.string().nullable() })
  .openapi("GifPage")

const listRoute = createRoute({
  method: "get",
  path: "/gifs",
  summary: "List your GIFs, newest first, one page at a time",
  description:
    "With `search`, only GIFs whose name or any single tag contains it (any case). To get the " +
    "next page, send back `nextCursor` as `cursor`, with the same `search`. It is `null` on the " +
    "last page.",
  middleware: [requireUser] as const,
  security: [{ bearerAuth: [] }],
  request: {
    query: z.object({
      search: z.string().trim().max(100).optional(),
      cursor: z.string().max(200).optional(),
      limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
    }),
  },
  responses: {
    200: {
      description: "One page of your GIFs",
      content: { "application/json": { schema: gifPageSchema } },
    },
    400: errorResponse("Search text is too long, or the cursor or limit is not valid"),
    401: errorResponse("Missing or invalid credentials"),
  },
})

// Multipart framing adds a little to the file itself; the exact file size is checked after parsing.
const MULTIPART_OVERHEAD_BYTES = 64 * 1024

const uploadRoute = createRoute({
  method: "post",
  path: "/gifs",
  summary: "Upload one GIF",
  description: `Send one file in the multipart field \`file\`. At most ${MAX_GIF_BYTES} bytes.`,
  middleware: [
    requireUser,
    rateLimit("uploads", (c) => c.var.user.id),
    bodyLimit({
      maxSize: MAX_GIF_BYTES + MULTIPART_OVERHEAD_BYTES,
      onError: (c) =>
        c.json(errorBody("FILE_TOO_LARGE", "GIFs can be at most 10 MB (10,000,000 bytes)."), 413),
    }),
  ] as const,
  security: [{ bearerAuth: [] }],
  request: {
    body: {
      required: true,
      content: {
        "multipart/form-data": {
          schema: z.object({ file: z.any().openapi({ type: "string", format: "binary" }) }),
        },
      },
    },
  },
  responses: {
    201: gifResponse("The saved GIF"),
    400: errorResponse("Missing or extra files"),
    401: errorResponse("Missing or invalid credentials"),
    413: errorResponse("The file is larger than 10,000,000 bytes"),
    415: errorResponse("The file is not a valid GIF"),
    429: errorResponse("Too many uploads; see Retry-After"),
    503: errorResponse("Storage is temporarily unavailable"),
  },
})

const getRoute = createRoute({
  method: "get",
  path: "/gifs/{id}",
  summary: "Get one of your GIFs",
  middleware: [requireUser] as const,
  security: [{ bearerAuth: [] }],
  request: { params: idParams },
  responses: {
    200: gifResponse("The GIF"),
    401: errorResponse("Missing or invalid credentials"),
    404: errorResponse("No such GIF in your library"),
  },
})

const updateRoute = createRoute({
  method: "patch",
  path: "/gifs/{id}",
  summary: "Rename a GIF or change its tags",
  description:
    "Omitted fields keep their values. An empty `tags` array clears the tags. Tags are trimmed, " +
    "blank ones dropped and case-insensitive duplicates removed before the limits apply.",
  middleware: [requireUser] as const,
  security: [{ bearerAuth: [] }],
  request: {
    params: idParams,
    body: { required: true, content: { "application/json": { schema: updateGifSchema } } },
  },
  responses: {
    200: gifResponse("The updated GIF"),
    400: errorResponse("Invalid name or tags, or unknown fields"),
    401: errorResponse("Missing or invalid credentials"),
    404: errorResponse("No such GIF in your library"),
  },
})

const deleteRoute = createRoute({
  method: "delete",
  path: "/gifs/{id}",
  summary: "Delete a GIF and revoke its link",
  middleware: [requireUser] as const,
  security: [{ bearerAuth: [] }],
  request: { params: idParams },
  responses: {
    204: { description: "Deleted. Its link stops working immediately." },
    401: errorResponse("Missing or invalid credentials"),
    404: errorResponse("No such GIF in your library"),
  },
})

const contentRoute = createRoute({
  method: "get",
  path: "/gifs/{id}/content",
  summary: "Download one of your GIFs",
  middleware: [requireUser] as const,
  security: [{ bearerAuth: [] }],
  request: { params: idParams },
  responses: {
    200: {
      description: "The GIF bytes",
      content: { "image/gif": { schema: z.string().openapi({ format: "binary" }) } },
    },
    401: errorResponse("Missing or invalid credentials"),
    404: errorResponse("No such GIF in your library"),
  },
})

const shareRoute = createRoute({
  method: "post",
  path: "/gifs/{id}/share-link",
  summary: "Create or get the GIF's public link",
  description: "Returns the same URL on repeated and concurrent requests until sharing stops.",
  middleware: [requireUser] as const,
  security: [{ bearerAuth: [] }],
  request: { params: idParams },
  responses: {
    200: {
      description: "The public link",
      content: { "application/json": { schema: shareLinkSchema } },
    },
    401: errorResponse("Missing or invalid credentials"),
    404: errorResponse("No such GIF in your library"),
  },
})

const unshareRoute = createRoute({
  method: "delete",
  path: "/gifs/{id}/share-link",
  summary: "Stop sharing a GIF",
  description: "The old link stops working. Sharing again creates a new URL.",
  middleware: [requireUser] as const,
  security: [{ bearerAuth: [] }],
  request: { params: idParams },
  responses: {
    204: { description: "The link no longer works" },
    401: errorResponse("Missing or invalid credentials"),
    404: errorResponse("No such GIF in your library"),
  },
})

/** Private GIF routes. Every query goes through the owner-scoped repository. */
export const gifRoutes = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })
  .openapi(listRoute, async (c) => {
    const { search, cursor, limit } = c.req.valid("query")
    const page = await createGifRepository(c.var.db).listForOwner(c.var.user.id, {
      search,
      cursor: cursor ? decodeCursor(cursor) : undefined,
      limit,
    })
    const nextCursor = page.nextCursor ? encodeCursor(page.nextCursor) : null
    return c.json({ items: page.rows.map(toGifItem), nextCursor }, 200)
  })
  .openapi(uploadRoute, async (c) => {
    const file = await readSingleFile(() => c.req.formData())
    const repository = createGifRepository(c.var.db)
    const row = await saveUploadedGif({ repository, storage: c.var.storage }, c.var.user.id, file)
    return c.json(toGifItem(row), 201)
  })
  .openapi(getRoute, async (c) => {
    const { id } = c.req.valid("param")
    const row = await createGifRepository(c.var.db).findForOwner(c.var.user.id, id)
    if (!row) throw notFound()
    return c.json(toGifItem(row), 200)
  })
  .openapi(updateRoute, async (c) => {
    const { id } = c.req.valid("param")
    const changes = c.req.valid("json")
    const row = await createGifRepository(c.var.db).updateForOwner(c.var.user.id, id, changes)
    if (!row) throw notFound()
    return c.json(toGifItem(row), 200)
  })
  .openapi(deleteRoute, async (c) => {
    const { id } = c.req.valid("param")
    // The row goes first, so the GIF and its link are gone even if storage is down.
    const storageKey = await createGifRepository(c.var.db).deleteForOwner(c.var.user.id, id)
    if (!storageKey) throw notFound()
    try {
      await c.var.storage.delete([storageKey])
    } catch (error) {
      console.error("Could not delete a GIF's stored object; the sweep will retry.", error)
    }
    return c.body(null, 204)
  })
  .openapi(contentRoute, async (c) => {
    const { id } = c.req.valid("param")
    const row = await createGifRepository(c.var.db).findForOwner(c.var.user.id, id)
    if (!row) throw notFound()
    const response = await serveGif(c, row.storageKey, "private, no-store")
    if (!response) throw notFound()
    return response
  })
  .openapi(shareRoute, async (c) => {
    const { id } = c.req.valid("param")
    const repository = createGifRepository(c.var.db)
    const token = await repository.shareForOwner(c.var.user.id, id, createShareToken())
    if (!token) throw notFound()
    return c.json({ url: shareUrl(c.var.config.webOrigin, token) }, 200)
  })
  .openapi(unshareRoute, async (c) => {
    const { id } = c.req.valid("param")
    const found = await createGifRepository(c.var.db).unshareForOwner(c.var.user.id, id)
    if (!found) throw notFound()
    return c.body(null, 204)
  })

/** Maps a row to the public shape. Storage keys and share tokens never leave the server. */
function toGifItem(row: GifRow): z.infer<typeof gifItemSchema> {
  return {
    id: row.id,
    name: row.name,
    tags: row.tags,
    sizeBytes: row.sizeBytes,
    width: row.width,
    height: row.height,
    createdAt: row.createdAt.toISOString(),
    isShared: row.shareToken !== null,
  }
}
