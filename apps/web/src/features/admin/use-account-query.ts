import { useEffect, useState } from "react"
import type { AccountQuery, SearchField } from "./use-accounts"

/** How long typing must pause before the search runs. */
export const SEARCH_DELAY_MS = 250

/**
 * The search box's text and the query it leads to. Kept out of the URL, unlike the library's
 * search, so other people's emails don't stay in the browser history.
 */
export function useAccountQuery() {
  const [text, setText] = useState("")
  const [query, setQuery] = useState<AccountQuery>({ field: "email", search: "", page: 1 })
  const search = text.trim()

  useEffect(() => {
    if (search === query.search) return
    const timer = setTimeout(
      () => setQuery((current) => ({ ...current, search, page: 1 })),
      SEARCH_DELAY_MS,
    )
    return () => clearTimeout(timer)
  }, [search, query.search])

  return {
    text,
    setText,
    query,
    setField: (field: SearchField) => setQuery({ field, search, page: 1 }),
    setPage: (page: number) => setQuery((current) => ({ ...current, page })),
    clearSearch() {
      setText("")
      setQuery((current) => ({ ...current, search: "", page: 1 }))
    },
  }
}
