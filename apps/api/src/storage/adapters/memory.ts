import type { FileStorage } from "../file-storage"

type MemoryObject = { bytes: Uint8Array; uploadedAt: Date }

/**
 * In-memory `FileStorage` for tests. `objects` is exposed so tests can inspect what was stored;
 * `now` lets a test control upload times; `pageSize` makes paging testable.
 */
export function createMemoryStorage({ now = () => new Date(), pageSize = 1000 } = {}) {
  const objects = new Map<string, MemoryObject>()

  const storage: FileStorage = {
    async put(key, bytes) {
      objects.set(key, { bytes: bytes.slice(), uploadedAt: now() })
    },
    async get(key) {
      const object = objects.get(key)
      if (!object) return null
      return { body: new Blob([object.bytes]).stream(), size: object.bytes.byteLength }
    },
    async delete(keys) {
      for (const key of keys) objects.delete(key)
    },
    async list({ prefix, cursor }) {
      // Like R2, the cursor stays valid when objects are deleted between pages: it is the last
      // key returned, and the next page starts after it.
      const matching = [...objects]
        .filter(([key]) => key.startsWith(prefix) && (!cursor || key > cursor))
        .map(([key, object]) => ({ key, uploadedAt: object.uploadedAt }))
        .sort((a, b) => (a.key < b.key ? -1 : 1))
      const page = matching.slice(0, pageSize)
      const more = matching.length > pageSize
      return { objects: page, cursor: more ? page.at(-1)?.key : undefined }
    },
  }

  return { ...storage, objects }
}
