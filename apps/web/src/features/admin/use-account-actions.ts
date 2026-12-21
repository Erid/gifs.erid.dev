import { useMutation, useQueryClient } from "@tanstack/react-query"
import { authClient, recheckSession } from "@/api/auth-client"
import { accountsKey, isAccessDenied } from "./use-accounts"

export type AccountAction = "ban" | "unban" | "revoke-sessions" | "remove"

/**
 * Changes someone's account. Nothing is shown as done early: the change counts once the server
 * confirms it and the list has been loaded again.
 */
export function useAccountAction(userId: string) {
  const queryClient = useQueryClient()
  const reloadAccounts = () => queryClient.invalidateQueries({ queryKey: accountsKey(userId) })

  return useMutation({
    mutationFn: async ({ action, accountId }: { action: AccountAction; accountId: string }) => {
      const { error } = await send(action, accountId)
      if (error) throw error
    },
    // Fail at once while offline. By default the request would wait, and ban or remove someone
    // whenever the connection came back.
    networkMode: "always",
    onSuccess: reloadAccounts,
    onError: (error) => {
      if (isAccessDenied(error)) recheckSession()
      // The account may have changed elsewhere, or the answer got lost: show what the server has.
      void reloadAccounts()
    },
  })
}

function send(action: AccountAction, userId: string): Promise<{ error: unknown }> {
  switch (action) {
    case "ban":
      return authClient.admin.banUser({ userId })
    case "unban":
      return authClient.admin.unbanUser({ userId })
    case "revoke-sessions":
      return authClient.admin.revokeUserSessions({ userId })
    case "remove":
      return authClient.admin.removeUser({ userId })
  }
}
