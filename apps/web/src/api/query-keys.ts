/**
 * Every private query starts with the signed-in user's ID, so data from one account can never be
 * served to another, even if a slow response arrives after switching accounts. Shared GIFs are
 * public and the same for everyone, so their key starts with "shared" instead.
 */
export const queryKeys = {
  user: (userId: string) => ["user", userId] as const,
  /** All GIF queries for a user; invalidating this refreshes every list and detail. */
  gifs: (userId: string) => ["user", userId, "gifs"] as const,
  /** Every search result; each holds the pages loaded so far. */
  gifLists: (userId: string) => [...queryKeys.gifs(userId), "list"] as const,
  /** One search result. An empty search is the whole library. */
  gifList: (userId: string, search: string) => [...queryKeys.gifLists(userId), { search }] as const,
  gif: (userId: string, id: string) => [...queryKeys.gifs(userId), "detail", id] as const,
  sharedGif: (token: string) => ["shared", token] as const,
}
