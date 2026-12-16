/**
 * Private object storage used by features. Adapters live next to this file; the runtime entry
 * point (worker.ts) picks one. Keys are opaque and never leave the server.
 */
export type FileStorage = {
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>
  /** Returns `null` when the object does not exist. */
  get(key: string): Promise<StoredObject | null>
  /** Deleting a missing object counts as success. */
  delete(keys: string[]): Promise<void>
  /** One page of objects whose keys start with `prefix`. Pass the returned cursor for the next. */
  list(options: { prefix: string; cursor?: string }): Promise<ObjectPage>
}

export type StoredObject = {
  body: ReadableStream<Uint8Array>
  size: number
}

export type ObjectPage = {
  objects: { key: string; uploadedAt: Date }[]
  /** Present when more objects remain. */
  cursor?: string
}
