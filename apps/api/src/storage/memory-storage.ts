import type { FileStorage } from "./file-storage"

/** In-memory `FileStorage` for tests. `objects` is exposed so tests can inspect what was stored. */
export function createMemoryStorage() {
  const objects = new Map<string, Uint8Array>()

  const storage: FileStorage = {
    async put(key, bytes) {
      objects.set(key, bytes.slice())
    },
    async get(key) {
      const bytes = objects.get(key)
      if (!bytes) return null
      return { body: new Blob([bytes]).stream(), size: bytes.byteLength }
    },
    async delete(keys) {
      for (const key of keys) objects.delete(key)
    },
  }

  return { ...storage, objects }
}
