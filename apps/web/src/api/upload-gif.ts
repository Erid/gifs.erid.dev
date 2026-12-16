import { apiUrl } from "../config"
import { recheckSession } from "../features/auth/auth-client"
import { ApiError, apiErrorFrom } from "./client"
import type { GifItem } from "./gifs"

export type UploadOptions = {
  /** Fraction of the file's bytes sent so far, from 0 to 1. */
  onProgress?: (fraction: number) => void
  signal?: AbortSignal
}

/**
 * Uploads one GIF. Uses XMLHttpRequest rather than fetch because only XHR reports upload
 * progress. Resolves once the API has validated and saved the file.
 */
export function uploadGif(
  file: File,
  { onProgress, signal }: UploadOptions = {},
): Promise<GifItem> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("POST", `${apiUrl}/gifs`)
    xhr.withCredentials = true

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total)
    }
    xhr.onload = () => {
      const body = parseJson(xhr.responseText)
      if (xhr.status === 201) {
        resolve(body as GifItem)
        return
      }
      if (xhr.status === 401) recheckSession()
      reject(apiErrorFrom(xhr.status, body, xhr.getResponseHeader("Retry-After")))
    }
    xhr.onerror = () => {
      reject(new ApiError(0, "NETWORK", "Upload failed. Check your connection and try again."))
    }
    xhr.onabort = () => reject(new DOMException("Upload cancelled.", "AbortError"))
    signal?.addEventListener("abort", () => xhr.abort(), { once: true })

    const form = new FormData()
    form.append("file", file)
    xhr.send(form)
  })
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}
