import type { Account } from "./use-accounts"

/**
 * What to call an account when acting on it. Accounts from before usernames go by their whole
 * email; the shorter form used elsewhere could name the wrong person.
 */
export function accountName(
  account: Pick<Account, "email" | "username" | "displayUsername">,
): string {
  return account.displayUsername || account.username || account.email
}
