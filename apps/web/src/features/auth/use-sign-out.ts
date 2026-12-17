import { useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "react-router"
import { authClient } from "@/api/auth-client"

/** Signs out, then drops every cached query so nothing from this account survives. */
export function useSignOut() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  return async function signOut() {
    try {
      await authClient.signOut()
    } finally {
      queryClient.clear()
      navigate("/sign-in", { replace: true })
    }
  }
}
