import { keepPreviousData, useQuery } from "@tanstack/react-query"
import type { InferResponseType } from "hono/client"
import { apiUrl } from "../config"
import { api, readError } from "./client"
import { queryKeys } from "./query-keys"

export type GifItem = InferResponseType<typeof api.gifs.$get, 200>["items"][number]

/**
 * The signed-in user's GIFs matching `search`, newest first. While a new search loads, the
 * previous results stay on screen (`isPlaceholderData` tells them apart).
 */
export function useGifs(userId: string, search: string) {
  return useQuery({
    queryKey: queryKeys.gifList(userId, search),
    queryFn: async ({ signal }) => {
      const query = search ? { search } : {}
      const response = await api.gifs.$get({ query }, { init: { signal } })
      if (!response.ok) throw await readError(response)
      return (await response.json()).items
    },
    placeholderData: keepPreviousData,
  })
}

/** One of the user's GIFs, for the editor. Fails with a 404 `ApiError` if it isn't theirs. */
export function useGif(userId: string, id: string) {
  return useQuery({
    queryKey: queryKeys.gif(userId, id),
    queryFn: async ({ signal }) => {
      const response = await api.gifs[":id"].$get({ param: { id } }, { init: { signal } })
      if (!response.ok) throw await readError(response)
      return response.json()
    },
    retry: false,
  })
}

/**
 * URL of a GIF's private bytes. Browsers send the session cookie with same-site image requests,
 * so this works directly in `<img src>`.
 */
export function gifContentUrl(id: string): string {
  return `${apiUrl}/gifs/${encodeURIComponent(id)}/content`
}
