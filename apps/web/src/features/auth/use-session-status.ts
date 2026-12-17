import { useState } from "react"
import { authClient } from "@/api/auth-client"

export type SessionStatus = "loading" | "signed-out" | "signed-in"

/**
 * Session state for route guards. Better Auth reports `isPending` again on every background
 * re-check while signed out, so treating that as "loading" would unmount the page (and wipe a
 * half-filled form). Only the first check after mounting counts as loading.
 */
export function useSessionStatus(): SessionStatus {
  const { data, isPending } = authClient.useSession()
  const [settled, setSettled] = useState(!isPending)

  // Adjusting state during render is React's recommended way to remember a past prop value.
  if (!isPending && !settled) setSettled(true)

  if (data) return "signed-in"
  return settled ? "signed-out" : "loading"
}
