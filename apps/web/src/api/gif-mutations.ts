import {
  hashKey,
  useMutation,
  useQueryClient,
  type QueryClient,
  type QueryFilters,
} from "@tanstack/react-query"
import { api, readError } from "./client"
import type { CachedGifList, GifItem } from "./gif-queries"
import { queryKeys } from "./query-keys"

export type GifChanges = { name?: string; tags?: string[] }

/**
 * Saves a new name and/or tags. Every cached list and the detail entry show the change at once,
 * then take the server's version of the GIF (it tidies tags). If the server refuses, they are
 * restored and the error is returned to the caller. Loaded pages are not fetched again, but
 * searches are, as the new name or tags may change what they match.
 */
export function useUpdateGif(userId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, changes }: { id: string; changes: GifChanges }) => {
      const response = await api.gifs[":id"].$patch({ param: { id }, json: changes })
      if (!response.ok) throw await readError(response)
      return response.json()
    },
    onMutate: async ({ id, changes }) => {
      const key = queryKeys.gifs(userId)
      // Stop in-flight fetches from overwriting the optimistic values.
      await queryClient.cancelQueries({ queryKey: key })
      const snapshot = queryClient.getQueriesData({ queryKey: key })
      patchCachedGif(queryClient, userId, id, changes)
      return { snapshot }
    },
    onSuccess: (saved) => {
      patchCachedGif(queryClient, userId, saved.id, saved)
      refetchIfFetching(queryClient, { queryKey: queryKeys.gifs(userId) })
      invalidateSearches(queryClient, userId)
    },
    onError: (_error, _variables, context) => {
      for (const [key, data] of context?.snapshot ?? []) queryClient.setQueryData(key, data)
      // The GIF may be gone or changed elsewhere: reload to show what the server has.
      void queryClient.invalidateQueries({ queryKey: queryKeys.gifs(userId) })
    },
  })
}

/**
 * Deletes a GIF. `keepalive` lets the request finish after the page closes. The library calls it
 * once the undo window ends (see `features/library/deferred-deletes.ts`).
 */
export async function sendDeleteGif(id: string, { keepalive }: { keepalive: boolean }) {
  const response = await api.gifs[":id"].$delete({ param: { id } }, { init: { keepalive } })
  if (!response.ok) throw await readError(response)
}

/** Drops a deleted GIF from every cached list and its detail entry, then refreshes the lists. */
export function forgetDeletedGif(queryClient: QueryClient, userId: string, id: string) {
  queryClient.removeQueries({ queryKey: queryKeys.gif(userId, id) })
  updateCachedLists(queryClient, userId, (items) => items.filter((gif) => gif.id !== id))
  void queryClient.invalidateQueries({ queryKey: queryKeys.gifs(userId) })
}

/**
 * Shows a just-uploaded GIF without reloading the pages already loaded. It is newer than every
 * other GIF, so it goes first in the whole library and the cursors of later pages stay valid.
 * Whether it matches a search is the server's call, so a search on screen reloads and the others
 * reload when next shown.
 */
export function addUploadedGif(queryClient: QueryClient, userId: string, gif: GifItem) {
  const library = queryKeys.gifList(userId, "")
  queryClient.setQueryData<CachedGifList>(library, (list) => {
    const [first, ...rest] = list?.pages ?? []
    if (!list || !first || list.pages.some((page) => page.items.some(({ id }) => id === gif.id))) {
      return list
    }
    return { ...list, pages: [{ ...first, items: [gif, ...first.items] }, ...rest] }
  })
  refetchIfFetching(queryClient, { queryKey: library, exact: true })
  invalidateSearches(queryClient, userId)
}

/**
 * Only the server decides what a search matches, so searches reload: at once if on screen,
 * otherwise when next shown. The whole library is left alone.
 */
function invalidateSearches(queryClient: QueryClient, userId: string) {
  const library = hashKey(queryKeys.gifList(userId, ""))
  void queryClient.invalidateQueries({
    queryKey: queryKeys.gifLists(userId),
    predicate: (query) => query.queryHash !== library,
  })
}

/**
 * Creates the GIF's public link, or returns the existing one. Resolves to the URL. Marks the GIF
 * shared in the cache rather than reloading every loaded page.
 */
export function useShareLink(userId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.gifs[":id"]["share-link"].$post({ param: { id } })
      if (!response.ok) throw await readError(response)
      return (await response.json()).url
    },
    onSuccess: (_url, id) => markShared(queryClient, userId, id, true),
    // The GIF may be gone or changed elsewhere: reload to show what the server has.
    onError: () => queryClient.invalidateQueries({ queryKey: queryKeys.gifs(userId) }),
  })
}

/** Turns the public link off. Sharing again later creates a new URL. */
export function useStopSharing(userId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.gifs[":id"]["share-link"].$delete({ param: { id } })
      if (!response.ok) throw await readError(response)
    },
    onSuccess: (_result, id) => markShared(queryClient, userId, id, false),
    onError: () => queryClient.invalidateQueries({ queryKey: queryKeys.gifs(userId) }),
  })
}

function markShared(queryClient: QueryClient, userId: string, id: string, isShared: boolean) {
  patchCachedGif(queryClient, userId, id, { isShared })
  refetchIfFetching(queryClient, { queryKey: queryKeys.gifs(userId) })
}

/** Applies `changes` to the GIF wherever it is cached: every loaded page, and its detail entry. */
function patchCachedGif(
  queryClient: QueryClient,
  userId: string,
  id: string,
  changes: Partial<Omit<GifItem, "id">>,
) {
  const apply = (gif: GifItem) => (gif.id === id ? { ...gif, ...changes } : gif)
  updateCachedLists(queryClient, userId, (items) => items.map(apply))
  queryClient.setQueryData<GifItem>(queryKeys.gif(userId, id), (gif) => gif && apply(gif))
}

/** Rewrites the items of every loaded page of every cached list, keeping the page cursors. */
function updateCachedLists(
  queryClient: QueryClient,
  userId: string,
  update: (items: GifItem[]) => GifItem[],
) {
  queryClient.setQueriesData<CachedGifList>(
    { queryKey: queryKeys.gifLists(userId) },
    (list) =>
      list && {
        ...list,
        pages: list.pages.map((page) => ({ ...page, items: update(page.items) })),
      },
  )
}

/**
 * A request already on its way began before the cache was changed, and its answer would replace
 * the change (a next page carries the pages it started from). Fetch those again.
 */
function refetchIfFetching(queryClient: QueryClient, filters: QueryFilters) {
  void queryClient.invalidateQueries({
    ...filters,
    predicate: (query) => query.state.fetchStatus === "fetching",
  })
}
