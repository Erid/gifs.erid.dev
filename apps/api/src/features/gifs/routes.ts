import { OpenAPIHono } from "@hono/zod-openapi"
import type { GifRow } from "../../db/gifs-schema"
import type { AppEnv } from "../../http/app-env"
import { AppError, validationHook } from "../../http/errors"
import {
  contentRoute,
  deleteRoute,
  getRoute,
  type GifItem,
  listRoute,
  shareRoute,
  unshareRoute,
  updateRoute,
  uploadRoute,
} from "./contract"
import { decodeCursor, encodeCursor } from "./lib/list-cursor"
import { createGifRepository } from "./lib/repository"
import { serveGif } from "./lib/serve-gif"
import { createShareToken, shareUrl } from "./lib/share-token"
import { readSingleFile, saveUploadedGif } from "./lib/upload"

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
function toGifItem(row: GifRow): GifItem {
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

function notFound() {
  return new AppError(404, "NOT_FOUND", "No such GIF in your library.")
}
