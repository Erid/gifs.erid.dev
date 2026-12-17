import { describeError } from "../../api/describe-error"
import type { GifItem } from "@/api/gif-queries"

export type UploadStatus = "queued" | "uploading" | "processing" | "uploaded" | "failed"

export type UploadEntry = {
  /** Unique per entry, so two files with the same name are tracked separately. */
  id: string
  file: File
  status: UploadStatus
  /** Fraction of bytes sent, from 0 to 1. */
  progress: number
  error?: string
}

export type UploadFn = (
  file: File,
  options: { onProgress: (fraction: number) => void; signal: AbortSignal },
) => Promise<GifItem>

export type UploadQueue = ReturnType<typeof createUploadQueue>

export const MAX_CONCURRENT_UPLOADS = 3
export const MAX_UPLOAD_BYTES = 10_000_000

/**
 * Runs uploads with limited concurrency and keeps every entry's status until it is cleared.
 * Plain TypeScript with a subscribe/getSnapshot pair, so React reads it through
 * `useSyncExternalStore` and tests drive it without rendering anything.
 */
export function createUploadQueue({
  upload,
  onUploaded,
  concurrency = MAX_CONCURRENT_UPLOADS,
}: {
  upload: UploadFn
  onUploaded?: (gif: GifItem) => void
  concurrency?: number
}) {
  let entries: UploadEntry[] = []
  let paused = false
  const listeners = new Set<() => void>()
  const controllers = new Map<string, AbortController>()

  function update(id: string, changes: Partial<UploadEntry>) {
    entries = entries.map((entry) => (entry.id === id ? { ...entry, ...changes } : entry))
    listeners.forEach((listener) => listener())
  }

  function startNext() {
    if (paused) return
    const active = entries.filter(isActive).length
    const waiting = entries.filter((entry) => entry.status === "queued")
    for (const entry of waiting.slice(0, Math.max(0, concurrency - active))) start(entry)
  }

  function start(entry: UploadEntry) {
    const controller = new AbortController()
    controllers.set(entry.id, controller)
    update(entry.id, { status: "uploading" })

    const onProgress = (fraction: number) => {
      // Every byte sent; the server is now validating and storing the file.
      update(
        entry.id,
        fraction >= 1 ? { progress: 1, status: "processing" } : { progress: fraction },
      )
    }

    upload(entry.file, { onProgress, signal: controller.signal })
      .then((gif) => {
        update(entry.id, { status: "uploaded", progress: 1 })
        onUploaded?.(gif)
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        update(entry.id, { status: "failed", error: describeError(error) })
      })
      .finally(() => {
        controllers.delete(entry.id)
        startNext()
      })
  }

  return {
    getEntries: () => entries,

    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },

    /** Adds files; ones that fail the client-side check are recorded as failed immediately. */
    add(files: File[]) {
      const added = files.map((file): UploadEntry => {
        const problem = precheck(file)
        return problem
          ? { id: crypto.randomUUID(), file, status: "failed", progress: 0, error: problem }
          : { id: crypto.randomUUID(), file, status: "queued", progress: 0 }
      })
      entries = [...entries, ...added]
      listeners.forEach((listener) => listener())
      startNext()
    },

    /** Removes uploaded and failed entries; queued and in-flight work stays. */
    clearFinished() {
      entries = entries.filter((entry) => entry.status === "queued" || isActive(entry))
      listeners.forEach((listener) => listener())
    },

    /**
     * Holds queued files back, e.g. while offline. Uploads already running carry on (and fail
     * with a clear message if the network is really gone).
     */
    pause() {
      paused = true
    },

    resume() {
      paused = false
      startNext()
    },

    /** Cancels in-flight uploads, e.g. when the user signs out. */
    abortAll() {
      controllers.forEach((controller) => controller.abort())
    },
  }
}

export function isActive(entry: UploadEntry): boolean {
  return entry.status === "uploading" || entry.status === "processing"
}

export function isFinished(entry: UploadEntry): boolean {
  return entry.status === "uploaded" || entry.status === "failed"
}

/** Mirrors the API's rules so obvious mistakes fail without a request. The API still decides. */
function precheck(file: File): string | undefined {
  const looksLikeGif = file.type === "image/gif" || file.name.toLowerCase().endsWith(".gif")
  if (!looksLikeGif) return "Only GIF files can be uploaded."
  if (file.size > MAX_UPLOAD_BYTES) return "GIFs can be at most 10 MB (10,000,000 bytes)."
  return undefined
}
