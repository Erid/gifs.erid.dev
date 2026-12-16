import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi"
import { bodyLimit } from "hono/body-limit"
import { requireUser } from "../../auth/require-user"
import type { AppEnv } from "../../http/app-env"
import { AppError, errorBody, errorSchema, validationHook } from "../../http/errors"
import { createGifRepository } from "./repository"
import type { GifRow } from "./schema"
import { readSingleFile, saveUploadedGif } from "./upload"
import { MAX_GIF_BYTES } from "./validate-gif"

export const gifItemSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    tags: z.array(z.string()),
    sizeBytes: z.int(),
    createdAt: z.iso.datetime(),
  })
  .openapi("Gif")

const errorResponse = (description: string) => ({
  description,
  content: { "application/json": { schema: errorSchema } },
})

const idParams = z.object({ id: z.uuid().openapi({ param: { name: "id", in: "path" } }) })

const listRoute = createRoute({
  method: "get",
  path: "/gifs",
  summary: "List your GIFs, newest first",
  middleware: [requireUser] as const,
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "Your GIFs",
      content: { "application/json": { schema: z.object({ items: z.array(gifItemSchema) }) } },
    },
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
    201: {
      description: "The saved GIF",
      content: { "application/json": { schema: gifItemSchema } },
    },
    400: errorResponse("Missing or extra files"),
    401: errorResponse("Missing or invalid credentials"),
    413: errorResponse("The file is larger than 10,000,000 bytes"),
    415: errorResponse("The file is not a valid GIF"),
    503: errorResponse("Storage is temporarily unavailable"),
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

/** Private GIF routes. Every query goes through the owner-scoped repository. */
export const gifRoutes = new OpenAPIHono<AppEnv>({ defaultHook: validationHook })
  .openapi(listRoute, async (c) => {
    const rows = await createGifRepository(c.var.db).listForOwner(c.var.user.id)
    return c.json({ items: rows.map(toGifItem) }, 200)
  })
  .openapi(uploadRoute, async (c) => {
    const file = await readSingleFile(() => c.req.formData())
    const repository = createGifRepository(c.var.db)
    const row = await saveUploadedGif({ repository, storage: c.var.storage }, c.var.user.id, file)
    return c.json(toGifItem(row), 201)
  })
  .openapi(contentRoute, async (c) => {
    const { id } = c.req.valid("param")
    const row = await createGifRepository(c.var.db).findForOwner(c.var.user.id, id)
    if (!row) throw new AppError(404, "NOT_FOUND", "No such GIF in your library.")

    const object = await c.var.storage.get(row.storageKey)
    if (!object) throw new AppError(404, "NOT_FOUND", "No such GIF in your library.")
    return c.body(object.body, 200, {
      "Content-Type": "image/gif",
      "Content-Length": String(object.size),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    })
  })

/** Maps a row to the public shape. Storage keys and share tokens never leave the server. */
function toGifItem(row: GifRow): z.infer<typeof gifItemSchema> {
  return {
    id: row.id,
    name: row.name,
    tags: row.tags,
    sizeBytes: row.sizeBytes,
    createdAt: row.createdAt.toISOString(),
  }
}
