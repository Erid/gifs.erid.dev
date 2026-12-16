import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi"
import type { AppEnv } from "../../http/app-env"
import { AppError, errorSchema, validationHook } from "../../http/errors"
import { rateLimit } from "../../http/rate-limit"
import { createGifRepository } from "../gifs/repository"
import { serveGif } from "../gifs/serve-gif"
import { isShareToken } from "../gifs/share-token"

const publicGifRoute = createRoute({
  method: "get",
  path: "/s/{token}",
  summary: "Open a shared GIF",
  description: "Anonymous. Works while the GIF exists and is shared; otherwise 404.",
  middleware: [rateLimit("publicLinks", (c) => c.req.header("cf-connecting-ip") ?? "unknown")],
  request: {
    params: z.object({ token: z.string().openapi({ param: { name: "token", in: "path" } }) }),
  },
  responses: {
    200: {
      description: "The GIF bytes",
      content: { "image/gif": { schema: z.string().openapi({ format: "binary" }) } },
    },
    404: {
      description: "Unknown, revoked or deleted link",
      content: { "application/json": { schema: errorSchema } },
    },
    429: {
      description: "Too many requests; see Retry-After",
      content: { "application/json": { schema: errorSchema } },
    },
  },
})

/**
 * Public share links. Each request resolves the token against live metadata, so edits keep the
 * link working and deletion or "stop sharing" breaks it at once. Never log the token.
 */
export const shareRoutes = new OpenAPIHono<AppEnv>({ defaultHook: validationHook }).openapi(
  publicGifRoute,
  async (c) => {
    const { token } = c.req.valid("param")
    const row = isShareToken(token)
      ? await createGifRepository(c.var.db).findByShareToken(token)
      : null
    const response = row && (await serveGif(c, row.storageKey, "no-store"))
    if (!response) throw new AppError(404, "NOT_FOUND", "This link doesn't work anymore.")
    return response
  },
)
