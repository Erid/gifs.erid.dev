// Mirrors the API's password limits (emailAndPassword in apps/api/src/auth/auth.ts), so problems
// show before the form is sent.

export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 128

/** The problem with a new password, if any. */
export function newPasswordProblem(password: string): string | undefined {
  if (!password) return "Enter a password."
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Use at least ${PASSWORD_MIN_LENGTH} characters for your password.`
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return `Use at most ${PASSWORD_MAX_LENGTH} characters for your password.`
  }
  return undefined
}
