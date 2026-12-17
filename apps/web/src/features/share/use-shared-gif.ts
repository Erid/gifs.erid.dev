import { queryOptions, useQuery } from "@tanstack/react-query"
import type { InferResponseType } from "hono/client"
import { api, readError } from "../../api/client"
import { queryKeys } from "../../api/query-keys"

export type SharedGif = InferResponseType<(typeof api.shares)[":token"]["$get"], 200>

/** The GIF behind a public link. See `sharedGifQuery`. */
export function useSharedGif(token: string) {
  return useQuery(sharedGifQuery(token))
}

/**
 * Resolves to the shared GIF, or `null` when the link is unknown, revoked or its GIF deleted.
 * Other failures (rate limit, network) are errors, so the page can offer to try again. The web
 * Worker passes its own `client`, which reaches the API from the server.
 */
export function sharedGifQuery(token: string, client: typeof api = api) {
  return queryOptions({
    queryKey: queryKeys.sharedGif(token),
    queryFn: async ({ signal }): Promise<SharedGif | null> => {
      const response = await client.shares[":token"].$get(
        { param: { token } },
        { init: { signal } },
      )
      if (response.status === 404) return null
      if (!response.ok) throw await readError(response)
      return response.json()
    },
    retry: false,
  })
}
