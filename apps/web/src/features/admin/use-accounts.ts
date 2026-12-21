import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { authClient, recheckSession } from "@/api/auth-client"
import { queryKeys } from "@/api/query-keys"

export const ACCOUNTS_PER_PAGE = 20

export type SearchField = "email" | "username"
/** Which accounts to list. An empty search is everyone; pages start at 1. */
export type AccountQuery = { field: SearchField; search: string; page: number }

/**
 * An account as `list-users` reports it: the same fields as the signed-in user. Better Auth's own
 * type for the list leaves out what the username plugin adds.
 */
export type Account = typeof authClient.$Infer.Session.user

export const accountsKey = (userId: string) => [...queryKeys.user(userId), "accounts"] as const

/**
 * One page of accounts, newest first. While another page or search loads, the previous one stays
 * (`isPlaceholderData`). Nothing is kept once the screen closes, as these are other people's emails.
 */
export function useAccounts(userId: string, query: AccountQuery) {
  return useQuery({
    queryKey: [...accountsKey(userId), query],
    queryFn: ({ signal }) => fetchAccounts(query, signal),
    placeholderData: keepPreviousData,
    gcTime: 0,
    retry: (failures, error) => !isAccessDenied(error) && failures < 1,
  })
}

async function fetchAccounts({ field, search, page }: AccountQuery, signal: AbortSignal) {
  const { data, error } = await authClient.admin.listUsers({
    query: {
      limit: ACCOUNTS_PER_PAGE,
      offset: (page - 1) * ACCOUNTS_PER_PAGE,
      sortBy: "createdAt",
      sortDirection: "desc",
      ...(search && searchParams(field, search)),
    },
    fetchOptions: { signal },
  })
  // The route guard closes the screen once it knows.
  if (isAccessDenied(error)) recheckSession()
  if (error) throw error
  // When its database query fails, Better Auth answers 200 with an empty list. Only a real answer
  // repeats the limit.
  if (!("limit" in data) || !data.limit) throw new Error("The account list is incomplete.")
  return { accounts: data.users as Account[], total: data.total }
}

/**
 * `searchField` accepts only the email or the unused `name`, so usernames go through the filter.
 * Matching is case-sensitive and both columns are stored in lowercase.
 */
function searchParams(field: SearchField, search: string) {
  const value = search.toLowerCase()
  return field === "email"
    ? ({ searchField: "email", searchOperator: "contains", searchValue: value } as const)
    : ({ filterField: "username", filterOperator: "contains", filterValue: value } as const)
}

/** Signed out, or no longer an admin. */
export function isAccessDenied(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("status" in error)) return false
  return error.status === 401 || error.status === 403
}
