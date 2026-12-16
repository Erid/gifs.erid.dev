/**
 * Every cached query starts with the signed-in user's ID, so data from one account can never be
 * served to another, even if a slow response arrives after switching accounts.
 */
export const queryKeys = {
  user: (userId: string) => ["user", userId] as const,
  /** All GIF queries for a user; invalidating this refreshes every list. */
  gifs: (userId: string) => ["user", userId, "gifs"] as const,
}
