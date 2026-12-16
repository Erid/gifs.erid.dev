import type { Context } from "hono"
import type { AppEnv } from "../../http/app-env"

/**
 * Streams a stored GIF, or returns `null` when its object is missing. `nosniff` stops browsers
 * from treating the bytes as anything but an image.
 */
export async function serveGif(c: Context<AppEnv>, storageKey: string, cacheControl: string) {
  const object = await c.var.storage.get(storageKey)
  if (!object) return null
  return c.body(object.body, 200, {
    "Content-Type": "image/gif",
    "Content-Length": String(object.size),
    "Cache-Control": cacheControl,
    "X-Content-Type-Options": "nosniff",
  })
}
