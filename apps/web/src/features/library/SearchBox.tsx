import { SearchIcon } from "lucide-react"
import { useEffect, useId, useState } from "react"
import { useSearchParams } from "react-router"
import { Input } from "@/components/ui/input"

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
    <div className="relative w-full">
      <label htmlFor={id} className="sr-only">
        Search by name or tag
      </label>
      <SearchIcon
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        id={id}
        type="search"
        value={text}
        maxLength={100}
        onChange={(event) => setText(event.target.value)}
        placeholder="Search by name or tag"
        className="h-9 pl-8"
      />
    </div>
  )
}
