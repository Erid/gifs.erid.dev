import { useEffect, useId, useState } from "react"
import { useSearchParams } from "react-router"

/** How long typing must pause before the search runs. */
export const SEARCH_DELAY_MS = 250

/**
 * Search field kept in `?q=`, so a search survives refreshes and can be linked. Typing updates
 * the URL after a short pause; clearing it elsewhere (for example "Clear search") updates the field.
 */
export function SearchBox() {
  const [params, setParams] = useSearchParams()
  const committed = params.get("q") ?? ""
  const [text, setText] = useState(committed)
  const [lastCommitted, setLastCommitted] = useState(committed)
  const id = useId()

  // The URL changed without typing here: show the new value. Comparing trimmed text keeps a
  // trailing space the person is still typing.
  if (committed !== lastCommitted) {
    setLastCommitted(committed)
    if (committed !== text.trim()) setText(committed)
  }

  useEffect(() => {
    const next = text.trim()
    if (next === committed) return
    const timer = setTimeout(() => {
      setParams(
        (current) => {
          const updated = new URLSearchParams(current)
          if (next) updated.set("q", next)
          else updated.delete("q")
          return updated
        },
        { replace: true },
      )
    }, SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [text, committed, setParams])

  return (
    <>
      <label htmlFor={id} className="sr-only">
        Search by name or tag
      </label>
      <input
        id={id}
        type="search"
        value={text}
        maxLength={100}
        onChange={(event) => setText(event.target.value)}
        placeholder="Search by name or tag"
        className="block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
      />
    </>
  )
}
