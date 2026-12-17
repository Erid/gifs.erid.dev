import type { FileStorage } from "../file-storage"

/** `FileStorage` backed by a Cloudflare R2 bucket binding. `wrangler dev` simulates it on disk. */
export function createR2Storage(bucket: R2Bucket): FileStorage {
  return {
    async put(key, bytes, contentType) {
      await bucket.put(key, bytes, { httpMetadata: { contentType } })
    },
    async get(key) {
      const object = await bucket.get(key)
      return object ? { body: object.body, size: object.size } : null
    },
    async delete(keys) {
      if (keys.length > 0) await bucket.delete(keys)
    },
    async list({ prefix, cursor }) {
      const page = await bucket.list({ prefix, cursor })
      return {
        objects: page.objects.map((object) => ({ key: object.key, uploadedAt: object.uploaded })),
        cursor: page.truncated ? page.cursor : undefined,
      }
    },
  }
}
