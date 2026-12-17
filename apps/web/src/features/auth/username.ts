import { authClient } from "@/api/auth-client"

export const USERNAME_MIN_LENGTH = 3
export const USERNAME_MAX_LENGTH = 30
export const USERNAME_HINT = `${USERNAME_MIN_LENGTH} to ${USERNAME_MAX_LENGTH} letters, digits, _ or .`

/** Mirrors the API's username rules (Better Auth's username plugin), so typos fail early. */
export function usernameProblem(username: string): string | undefined {
  if (!username) return "Choose a username."
  if (username.length < USERNAME_MIN_LENGTH) {
    return `Use at least ${USERNAME_MIN_LENGTH} characters for your username.`
  }
  if (username.length > USERNAME_MAX_LENGTH) {
    return `Use at most ${USERNAME_MAX_LENGTH} characters for your username.`
  }
  if (!/^[A-Za-z0-9_.]+$/.test(username)) return "Use only letters, digits, _ and ."
  return undefined
}

export const USERNAME_TAKEN = "That username is taken. Try another."

/**
 * Asks the API whether someone already has this username, ignoring case. Any failure answers
 * "not taken": the check only saves a round trip, and sign-up or saving checks again.
 */
export async function isUsernameTaken(username: string): Promise<boolean> {
  try {
    const { data } = await authClient.isUsernameAvailable({ username })
    return data?.available === false
  } catch {
    return false
  }
}
