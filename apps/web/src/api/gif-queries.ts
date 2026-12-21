import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query"
import type { InferResponseType } from "hono/client"
import { apiUrl } from "@/config"
import { api, readError } from "./client"
import { queryKeys } from "./query-keys"

/** One page of a GIF list; `nextCursor` is null on the last page. */
export type GifPage = InferResponseType<typeof api.gifs.$get, 200>
export type GifItem = GifPage["items"][number]
/** How a list is cached: the pages loaded so far, in order. */
export type CachedGifList = InfiniteData<GifPage, string | undefined>

/**
 * The signed-in user's GIFs matching `search`, newest first, one page at a time: `data` is every
 * GIF loaded so far, and `fetchNextPage` adds the next page. While a new search loads, the
 * previous results stay on screen (`isPlaceholderData` tells them apart).
 */
export function useGifs(userId: string, search: string) {
  return useInfiniteQuery({
    queryKey: queryKeys.gifList(userId, search),
    queryFn: async ({ pageParam: cursor, signal }) => {
      const query = { ...(search && { search }), ...(cursor && { cursor }) }
      const response = await api.gifs.$get({ query }, { init: { signal } })
      if (!response.ok) throw await readError(response)
      return response.json()
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    select: (data) => data.pages.flatMap((page) => page.items),
    placeholderData: keepPreviousData,
  })
}

/**
 * One of the user's GIFs, for the editor. Fails with a 404 `ApiError` if it isn't theirs. Opened
 * from the library, it starts with the copy already in a cached list and fetches a fresh one. If
 * that fails, the copy stays, so a dropped connection can't take the editor's unsaved edits.
 */
export function useGif(userId: string, id: string) {
  const queryClient = useQueryClient()
  return useQuery({
    queryKey: queryKeys.gif(userId, id),
    queryFn: async ({ signal }) => {
      const response = await api.gifs[":id"].$get({ param: { id } }, { init: { signal } })
      if (!response.ok) throw await readError(response)
      return response.json()
    },
    initialData: () => findInLists(queryClient, userId, id),
    // Counts as stale, however recent the list.
    initialDataUpdatedAt: 0,
    retry: false,
  })
}

function findInLists(queryClient: QueryClient, userId: string, id: string): GifItem | undefined {
  const lists = queryClient.getQueriesData<CachedGifList>({ queryKey: queryKeys.gifLists(userId) })
  for (const [, list] of lists) {
    for (const page of list?.pages ?? []) {
      const match = page.items.find((gif) => gif.id === id)
      if (match) return match
    }
  }
  return undefined
}

/**
 * URL of a GIF's private bytes. Browsers send the session cookie with same-site image requests,
 * so this works directly in `<img src>`.
 */
export function gifContentUrl(id: string): string {
  return `${apiUrl}/gifs/${encodeURIComponent(id)}/content`
}
