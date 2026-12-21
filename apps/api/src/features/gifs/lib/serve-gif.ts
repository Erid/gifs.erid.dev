import type { Context } from "hono"
import type { AppEnv } from "../../../http/app-env"

/**
 * Streams a stored GIF, or returns `null` when its object is missing. `nosniff` stops browsers
 * from treating the bytes as anything but an image. With `downloadAs`, browsers save the file
 * under that name instead of showing it.
 */
export async function serveGif(
  c: Context<AppEnv>,
  storageKey: string,
  cacheControl: string,
  downloadAs?: string,
) {
  const object = await c.var.storage.get(storageKey)
  if (!object) return null
  return c.body(object.body, 200, {
    "Content-Type": "image/gif",
    "Content-Length": String(object.size),
    "Cache-Control": cacheControl,
    "X-Content-Type-Options": "nosniff",
    ...(downloadAs && { "Content-Disposition": attachment(downloadName(downloadAs)) }),
  })
}

/** Keeps the owner's name, adding `.gif` when it lacks one, so the download opens as an image. */
function downloadName(name: string): string {
  return /\.gif$/i.test(name) ? name : `${name}.gif`
}

/**
 * An `attachment` header carrying any name safely (RFC 6266): a plain-ASCII fallback with quotes,
 * backslashes and control characters replaced, and the exact name percent-encoded in `filename*`.
 */
function attachment(name: string): string {
  const fallback = name.replace(/[^\x20-\x7e]|["\\]/g, "_")
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  )
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`
}
