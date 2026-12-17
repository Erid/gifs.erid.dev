import { authClient } from "@/api/auth-client"

/** The signed-in user. Only call inside routes wrapped by `RequireSession`. */
export function useCurrentUser() {
  const { data } = authClient.useSession()
  if (!data) {
    throw new Error("useCurrentUser must be used inside RequireSession.")
  }
  return data.user
}
