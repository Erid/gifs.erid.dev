/** The username fields Better Auth's username plugin adds to a user. */
type UsernameFields = {
  email: string
  username?: string | null
  displayUsername?: string | null
}

/**
 * The username as its owner spelled it, or null for accounts from before usernames.
 * `username` itself is the lowercase copy that keeps names unique; clients never need it.
 */
export function usernameOf({ username, displayUsername }: UsernameFields): string | null {
  return displayUsername || username || null
}

/**
 * What clients show for a user: the username, or for older accounts the part of the email
 * before the "@". The web app applies the same rule to the session (features/auth/display-name).
 */
export function displayNameOf(user: UsernameFields): string {
  return usernameOf(user) ?? (user.email.split("@")[0] || user.email)
}
