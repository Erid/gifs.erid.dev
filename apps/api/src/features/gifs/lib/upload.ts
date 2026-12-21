import type { FileStorage } from "../../../storage/file-storage"
import { AppError } from "../../../http/errors"
import { MAX_GIF_BYTES, NAME_MAX_LENGTH } from "../limits"
import type { GifRepository } from "./repository"
import type { GifRow } from "../../../db/gifs-schema"
import { validateGif } from "./validate-gif"

/** Every GIF object lives under this prefix, so the sweep never touches anything else. */
export const STORAGE_KEY_PREFIX = "gifs/"

/**
 * Validates an uploaded file, stores its bytes and records it for the owner. Bytes are stored
 * before the row exists, so a listed GIF always has content; if the insert fails, the object is
 * removed again (and the scheduled sweep catches anything a crash leaves behind).
 */
export async function saveUploadedGif(
  { repository, storage }: { repository: GifRepository; storage: FileStorage },
  ownerId: string,
  file: File,
): Promise<GifRow> {
  if (file.size > MAX_GIF_BYTES) {
    throw new AppError(413, "FILE_TOO_LARGE", "GIFs can be at most 10 MB (10,000,000 bytes).")
  }
  const bytes = new Uint8Array(await file.arrayBuffer())
  const check = validateGif(bytes)
  if (!check.ok) {
    throw new AppError(415, "INVALID_GIF", `Choose a valid GIF. ${check.reason}`)
  }

  const storageKey = `${STORAGE_KEY_PREFIX}${crypto.randomUUID()}`
  try {
    await storage.put(storageKey, bytes, "image/gif")
  } catch (error) {
    console.error("Storage put failed", error)
    throw new AppError(503, "STORAGE_UNAVAILABLE", "Storage is unavailable. Try again shortly.")
  }

  try {
    return await repository.insertForOwner(ownerId, {
      storageKey,
      name: displayNameFromFilename(file.name),
      sizeBytes: bytes.byteLength,
      width: check.width,
      height: check.height,
    })
  } catch (error) {
    // If the row insert fails, remove the stored object
    await storage.delete([storageKey]).catch(() => undefined)
    throw error
  }
}

/** Reads exactly one `file` field from a multipart body. */
export async function readSingleFile(formData: () => Promise<FormData>): Promise<File> {
  let form: FormData
  try {
    form = await formData()
  } catch {
    throw new AppError(400, "INVALID_REQUEST", "Send the GIF as multipart/form-data.")
  }
  const files = form.getAll("file")
  const [file] = files
  if (files.length !== 1 || !(file instanceof File)) {
    throw new AppError(400, "INVALID_REQUEST", "Send exactly one file in the `file` field.")
  }
  return file
}

/** Filenames are untrusted: drop any path, control characters and surrounding spaces. */
export function displayNameFromFilename(filename: string): string {
  const base = filename.split(/[\\/]/).pop() ?? ""
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, "").trim()
  const name = Array.from(cleaned).slice(0, NAME_MAX_LENGTH).join("").trim()
  return name || "untitled.gif"
}
