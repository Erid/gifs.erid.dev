import { OpenAPIHono } from "@hono/zod-openapi"
import type { Context } from "hono"
import type { AppEnv } from "../../http/app-env"
import { AppError, validationHook } from "../../http/errors"
import { createGifRepository } from "../gifs/lib/repository"
import { serveGif } from "../gifs/lib/serve-gif"
import { isShareToken, shareDownloadUrl, shareImageUrl } from "../gifs/lib/share-token"
import { sharedGifRoute, sharedImageRoute } from "./contract"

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
