import { useQuery } from "@tanstack/react-query"
import type { InferResponseType } from "hono/client"
import { apiUrl } from "../config"
import { api, readError } from "./client"
import { queryKeys } from "./query-keys"

export type GifItem = InferResponseType<typeof api.gifs.$get, 200>["items"][number]

/** The signed-in user's GIFs, newest first. */
export function useGifs(userId: string) {
  return useQuery({
    queryKey: queryKeys.gifs(userId),
    queryFn: async ({ signal }) => {
      const response = await api.gifs.$get(undefined, { init: { signal } })
      if (!response.ok) throw await readError(response)
      return (await response.json()).items
    },
  })
}

/**
 * URL of a GIF's private bytes. Browsers send the session cookie with same-site image requests,
 * so this works directly in `<img src>`.
 */
export function gifContentUrl(id: string): string {
  return `${apiUrl}/gifs/${encodeURIComponent(id)}/content`
}
