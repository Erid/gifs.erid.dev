import { createRoute, z } from "@hono/zod-openapi"
import { bodyLimit } from "hono/body-limit"
import { requireUser } from "../../auth/require-user"
import { errorBody, errorResponse } from "../../http/errors"
import { rateLimit } from "../../rate-limit/middleware"
import { MAX_GIF_BYTES, MAX_TAGS, NAME_MAX_LENGTH, TAG_MAX_LENGTH } from "./limits"

// What the private GIF routes accept and return. The handlers live in routes.ts.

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

export type GifItem = z.infer<typeof gifItemSchema>

/**
 * Body of `PATCH /gifs/{id}`. Omitted fields keep their values; unknown fields are rejected.
 * Tags are cleaned first (see `normalizeTags`), then checked against the limits.
 */
export const updateGifSchema = z
  .strictObject({
    name: z
      .string()
      .trim()
      .min(1, "Enter a name.")
      .max(NAME_MAX_LENGTH, `Names can be at most ${NAME_MAX_LENGTH} characters.`)
      .optional(),
    tags: z
      .array(z.string())
      .transform(normalizeTags)
      .pipe(
        z
          .array(
            z.string().max(TAG_MAX_LENGTH, `Tags can be at most ${TAG_MAX_LENGTH} characters.`),
          )
          .max(MAX_TAGS, `Use at most ${MAX_TAGS} tags.`),
      )
      .optional(),
  })
  .refine((changes) => changes.name !== undefined || changes.tags !== undefined, {
    message: "Send a name, tags or both.",
  })
  .openapi("GifChanges")

/** The fields an edit changes, already trimmed and cleaned. */
export type GifChanges = z.infer<typeof updateGifSchema>

const gifPageSchema = z
  .object({ items: z.array(gifItemSchema), nextCursor: z.string().nullable() })
  .openapi("GifPage")

const shareLinkSchema = z.object({ url: z.url() }).openapi("ShareLink")

const idParams = z.object({ id: z.uuid().openapi({ param: { name: "id", in: "path" } }) })

const DEFAULT_PAGE_SIZE = 50
const MAX_PAGE_SIZE = 100

// Multipart framing adds a little to the file itself; the exact file size is checked after parsing.
const MULTIPART_OVERHEAD_BYTES = 64 * 1024

export const listRoute = createRoute({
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

export const uploadRoute = createRoute({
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

export const getRoute = createRoute({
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

export const updateRoute = createRoute({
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

export const deleteRoute = createRoute({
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

export const contentRoute = createRoute({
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

export const shareRoute = createRoute({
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

export const unshareRoute = createRoute({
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

/** Trims tags, drops blank ones and keeps the first spelling of case-insensitive duplicates. */
export function normalizeTags(tags: string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const tag of tags.map((tag) => tag.trim())) {
    const folded = tag.toLowerCase()
    if (tag === "" || seen.has(folded)) continue
    seen.add(folded)
    result.push(tag)
  }
  return result
}

function gifResponse(description: string) {
  return { description, content: { "application/json": { schema: gifItemSchema } } }
}
