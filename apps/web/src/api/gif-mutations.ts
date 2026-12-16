import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query"
import { api, readError } from "./client"
import type { GifItem } from "./gifs"
import { queryKeys } from "./query-keys"

export type GifChanges = { name?: string; tags?: string[] }

/**
 * Saves a new name and/or tags. Every cached list and the detail entry show the change at once;
 * if the server refuses, they are restored and the error is returned to the caller.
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
    onError: (_error, _variables, context) => {
      for (const [key, data] of context?.snapshot ?? []) queryClient.setQueryData(key, data)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.gifs(userId) }),
  })
}

/** Deletes a GIF after the server confirms, then refreshes every list. Not optimistic. */
export function useDeleteGif(userId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.gifs[":id"].$delete({ param: { id } })
      if (!response.ok) throw await readError(response)
    },
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: queryKeys.gif(userId, id) })
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.gifs(userId) }),
  })
}

/** Creates the GIF's public link, or returns the existing one. Resolves to the URL. */
export function useShareLink(userId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.gifs[":id"]["share-link"].$post({ param: { id } })
      if (!response.ok) throw await readError(response)
      return (await response.json()).url
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.gifs(userId) }),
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
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.gifs(userId) }),
  })
}

/** Applies `changes` to the GIF wherever it is cached: every list, and its detail entry. */
function patchCachedGif(queryClient: QueryClient, userId: string, id: string, changes: GifChanges) {
  const apply = (gif: GifItem) => (gif.id === id ? { ...gif, ...changes } : gif)
  queryClient.setQueriesData<GifItem[] | GifItem>({ queryKey: queryKeys.gifs(userId) }, (data) => {
    if (Array.isArray(data)) return data.map(apply)
    return data ? apply(data) : data
  })
}
