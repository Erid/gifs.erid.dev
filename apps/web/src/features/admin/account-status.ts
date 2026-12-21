import type { Account } from "./use-accounts"

/** Better Auth lifts an expired ban only at the next sign-in, so `banned` can outlast it. */
export function isBanned({ banned, banExpires }: Pick<Account, "banned" | "banExpires">): boolean {
  if (!banned) return false
  return !banExpires || new Date(banExpires).getTime() > Date.now()
}
