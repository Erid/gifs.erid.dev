import { describe, expect, it, vi } from "vitest"
import { ApiError } from "../../api/client"
import type { GifItem } from "@/api/gif-queries"
import { gifItem } from "../../../test/fixtures"
import { createUploadQueue, type UploadFn } from "./upload-queue"

describe("upload queue", () => {
  it("moves an upload through uploading, processing and uploaded", async () => {
    const { queue, uploads } = setup()
    queue.add([gif("a.gif")])
    expect(statuses(queue)).toEqual(["uploading"])

    uploads[0]!.progress(0.4)
    expect(queue.getEntries()[0]).toMatchObject({ status: "uploading", progress: 0.4 })

    uploads[0]!.progress(1)
    expect(statuses(queue)).toEqual(["processing"])

    await uploads[0]!.succeed()
    expect(statuses(queue)).toEqual(["uploaded"])
  })

  it("runs at most three uploads at once and starts the next when one finishes", async () => {
    const { queue, uploads } = setup()
    queue.add([gif("1.gif"), gif("2.gif"), gif("3.gif"), gif("4.gif")])
    expect(statuses(queue)).toEqual(["uploading", "uploading", "uploading", "queued"])

    await uploads[1]!.succeed()
    expect(statuses(queue)).toEqual(["uploading", "uploaded", "uploading", "uploading"])
  })

  it("holds files while paused, lets running uploads finish, and starts them on resume", async () => {
    const { queue, uploads } = setup()
    queue.add([gif("running.gif")])
    queue.pause()
    queue.add([gif("waiting.gif")])
    expect(statuses(queue)).toEqual(["uploading", "queued"])

    await uploads[0]!.succeed()
    expect(statuses(queue)).toEqual(["uploaded", "queued"])

    queue.resume()
    expect(statuses(queue)).toEqual(["uploaded", "uploading"])
  })

  it("tracks files with the same name separately", async () => {
    const { queue, uploads } = setup()
    queue.add([gif("same.gif"), gif("same.gif")])
    await uploads[0]!.fail("Choose a valid GIF.")

    const [first, second] = queue.getEntries()
    expect(first?.id).not.toBe(second?.id)
    expect(statuses(queue)).toEqual(["failed", "uploading"])
  })

  it("records the server's error message on failure", async () => {
    const { queue, uploads } = setup()
    queue.add([gif("bad.gif")])
    await uploads[0]!.fail("Choose a valid GIF. The GIF is incomplete.")
    expect(queue.getEntries()[0]).toMatchObject({
      status: "failed",
      error: "Choose a valid GIF. The GIF is incomplete.",
    })
  })

  it("fails non-GIFs and oversized files without uploading them", () => {
    const { queue, upload } = setup()
    queue.add([
      new File(["text"], "notes.txt", { type: "text/plain" }),
      new File([new Uint8Array(10_000_001)], "huge.gif", { type: "image/gif" }),
    ])
    expect(statuses(queue)).toEqual(["failed", "failed"])
    expect(queue.getEntries().map((entry) => entry.error)).toEqual([
      "Only GIF files can be uploaded.",
      "GIFs can be at most 10 MB (10,000,000 bytes).",
    ])
    expect(upload).not.toHaveBeenCalled()
  })

  it("clears finished entries but keeps queued and active ones", async () => {
    const { queue, uploads } = setup()
    queue.add([gif("1.gif"), gif("2.gif"), gif("3.gif"), gif("4.gif"), gif("5.gif")])
    await uploads[0]!.succeed()
    await uploads[1]!.fail("Nope")

    queue.clearFinished()
    expect(queue.getEntries().map((entry) => entry.file.name)).toEqual(["3.gif", "4.gif", "5.gif"])
  })

  it("passes on each uploaded GIF as it finishes, so the list grows per file", async () => {
    const onUploaded = vi.fn()
    const { queue, uploads } = setup({ onUploaded })
    queue.add([gif("a.gif"), gif("b.gif")])

    await uploads[0]!.succeed()
    expect(onUploaded).toHaveBeenCalledTimes(1)
    expect(onUploaded).toHaveBeenLastCalledWith(expect.objectContaining({ name: "a.gif" }))
    await uploads[1]!.succeed()
    expect(onUploaded).toHaveBeenCalledTimes(2)
  })

  it("aborts in-flight uploads without marking them failed", async () => {
    const { queue, uploads } = setup()
    queue.add([gif("a.gif")])
    queue.abortAll()

    expect(uploads[0]!.signal.aborted).toBe(true)
    await uploads[0]!.fail("aborted")
    expect(statuses(queue)).toEqual(["uploading"])
  })

  it("tells subscribers about every change", () => {
    const { queue } = setup()
    const listener = vi.fn()
    queue.subscribe(listener)
    queue.add([gif("a.gif")])
    expect(listener).toHaveBeenCalled()
  })
})

type PendingUpload = {
  signal: AbortSignal
  progress: (fraction: number) => void
  succeed: () => Promise<void>
  fail: (message: string) => Promise<void>
}

/** A queue whose uploads stay pending until the test settles them. */
function setup({ onUploaded }: { onUploaded?: (gif: GifItem) => void } = {}) {
  const uploads: PendingUpload[] = []
  const upload = vi.fn<UploadFn>(
    (file, { onProgress, signal }) =>
      new Promise((resolve, reject) => {
        uploads.push({
          signal,
          progress: onProgress,
          succeed: async () => {
            resolve(gifItem({ name: file.name }))
            await flush()
          },
          fail: async (message) => {
            // As the API refuses a file: a 4xx with a message written for people.
            reject(new ApiError(422, "INVALID_GIF", message))
            await flush()
          },
        })
      }),
  )
  const queue = createUploadQueue({ upload, onUploaded })
  return { queue, uploads, upload }
}

function gif(name: string) {
  return new File([new Uint8Array([0x47, 0x49, 0x46])], name, { type: "image/gif" })
}

function statuses(queue: ReturnType<typeof createUploadQueue>) {
  return queue.getEntries().map((entry) => entry.status)
}

function flush() {
  return new Promise((resolve) => setTimeout(resolve, 0))
}
