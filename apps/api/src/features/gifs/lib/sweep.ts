import type { FileStorage } from "../../../storage/file-storage"
import type { GifRepository } from "./repository"
import { STORAGE_KEY_PREFIX } from "./upload"

/**
 * Objects younger than this are left alone: an upload stores its bytes a moment before its row
 * exists, and the sweep must not delete them in between.
 */
export const SWEEP_GRACE_MS = 60 * 60 * 1000

/**
 * Deletes stored GIFs that no row refers to. They are left behind when deleting an object fails
 * after its row is gone, when an upload crashes between the two writes, and when an account is
 * deleted (rows cascade, objects don't). Runs from the Worker's scheduled handler.
 */
export async function sweepOrphanedObjects(deps: {
  repository: GifRepository
  storage: FileStorage
  now: Date
}): Promise<{ checked: number; deleted: number }> {
  const { repository, storage, now } = deps
  const cutoff = now.getTime() - SWEEP_GRACE_MS
  let checked = 0
  let deleted = 0
  let cursor: string | undefined

  do {
    const page = await storage.list({ prefix: STORAGE_KEY_PREFIX, cursor })
    const oldKeys = page.objects
      .filter((object) => object.uploadedAt.getTime() < cutoff)
      .map((object) => object.key)
    const existing = await repository.findExistingStorageKeys(oldKeys)
    const orphans = oldKeys.filter((key) => !existing.has(key))
    await storage.delete(orphans)

    checked += page.objects.length
    deleted += orphans.length
    cursor = page.cursor
  } while (cursor)

  return { checked, deleted }
}
