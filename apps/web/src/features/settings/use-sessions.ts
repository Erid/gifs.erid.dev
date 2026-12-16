import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { queryKeys } from "../../api/query-keys"
import { authClient } from "../auth/auth-client"

/** One signed-in device, as Better Auth's `list-sessions` reports it. */
export type DeviceSession = {
  id: string
  token: string
  userAgent?: string | null
  ipAddress?: string | null
  createdAt: Date | string
  updatedAt: Date | string
}

export const sessionsKey = (userId: string) => [...queryKeys.user(userId), "sessions"] as const

/** The account's signed-in devices, most recently active first. */
export function useSessions(userId: string) {
  return useQuery({
    queryKey: sessionsKey(userId),
    queryFn: async (): Promise<DeviceSession[]> => {
      const { data, error } = await authClient.listSessions()
      if (error) throw error
      return [...data].sort((a, b) => time(b.updatedAt) - time(a.updatedAt))
    },
  })
}

/** Signs out one other device, or every other device; then refreshes the list. */
export function useRevokeSessions(userId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (target: { token: string } | "others") => {
      const { error } =
        target === "others"
          ? await authClient.revokeOtherSessions()
          : await authClient.revokeSession({ token: target.token })
      if (error) throw error
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: sessionsKey(userId) }),
  })
}

function time(value: Date | string): number {
  return new Date(value).getTime()
}
