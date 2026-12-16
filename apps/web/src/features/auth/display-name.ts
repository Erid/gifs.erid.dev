/** The parts of a user that name them on screen. The email itself is never shown in the shell. */
export type NamedUser = {
  email: string
  username?: string | null
  displayUsername?: string | null
}

/**
 * The username as its owner spelled it. Accounts from before usernames fall back to the part of
 * the email before the "@", until they choose one in settings.
 */
export function displayName({ email, username, displayUsername }: NamedUser): string {
  return displayUsername || username || email.split("@")[0] || email
}
