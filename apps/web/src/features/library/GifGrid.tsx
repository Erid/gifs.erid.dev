import { useEffect, useRef } from "react"
import { Link, useLocation } from "react-router"
import { gifContentUrl, type GifItem } from "../../api/gifs"

type GifGridProps = {
  gifs: GifItem[] | undefined
  isPending: boolean
  error: Error | null
  onRetry: () => void
  /** The active search; empty for the whole library. */
  search: string
  /** True while results for a new search load and the previous ones are still shown. */
  isUpdating: boolean
  onClearSearch: () => void
}

/** The user's GIFs, with distinct loading, failure, empty-library and no-match states. */
export function GifGrid(props: GifGridProps) {
  const { gifs, isPending, error, onRetry, search, isUpdating, onClearSearch } = props

  if (isPending) {
    return (
      <ul aria-label="Loading your GIFs" aria-busy="true" className={gridClass}>
        {Array.from({ length: 6 }, (_, index) => (
          <li key={index} className="aspect-square animate-pulse rounded-lg bg-slate-200" />
        ))}
      </ul>
    )
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-red-200 bg-red-50 px-6 py-10 text-center"
      >
        <p className="font-medium text-red-800">Your GIFs couldn’t be loaded.</p>
        <p className="mt-1 text-sm text-red-700">{error.message}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-md border border-red-300 bg-white px-3 py-1.5 text-sm font-medium text-red-800 hover:bg-red-100"
        >
          Try again
        </button>
      </div>
    )
  }

  if (gifs?.length === 0 && search) {
    return (
      <section
        aria-label="Search results"
        className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center"
      >
        <h2 className="text-lg font-semibold">No GIFs match “{search}”</h2>
        <p className="mt-1 text-sm text-slate-600">Names and tags are searched.</p>
        <button
          type="button"
          onClick={onClearSearch}
          className="mt-4 rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100"
        >
          Clear search
        </button>
      </section>
    )
  }

  if (!gifs || gifs.length === 0) {
    return (
      <section
        aria-label="Your GIFs"
        className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-white px-6 py-20 text-center"
      >
        <h2 className="text-lg font-semibold">No GIFs yet</h2>
        <p className="mt-1 text-sm text-slate-600">
          Drop GIFs anywhere here, or use Upload GIFs. Up to 10 MB each.
        </p>
      </section>
    )
  }

  return (
    <ul
      aria-label="Your GIFs"
      aria-busy={isUpdating}
      className={`${gridClass} transition-opacity ${isUpdating ? "opacity-60" : ""}`}
    >
      {gifs.map((gif) => (
        <li key={gif.id}>
          <GifCard gif={gif} />
        </li>
      ))}
    </ul>
  )
}

const gridClass = "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4"

/** Opens the editor, keeping the current search in the URL. Takes focus back when it closes. */
function GifCard({ gif }: { gif: GifItem }) {
  const { search, state } = useLocation()
  const link = useRef<HTMLAnchorElement>(null)
  const returningHere = isReturnFrom(state, gif.id)

  useEffect(() => {
    if (returningHere) link.current?.focus()
  }, [returningHere])

  return (
    <Link
      ref={link}
      to={{ pathname: `/gifs/${gif.id}`, search }}
      className="block overflow-hidden rounded-lg border border-slate-200 bg-white hover:border-indigo-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
    >
      {/* Decorative: the link is named by the GIF's name below. */}
      <img
        src={gifContentUrl(gif.id)}
        alt=""
        loading="lazy"
        className="aspect-square w-full bg-slate-100 object-cover"
      />
      <div className="space-y-1 px-3 py-2 text-sm">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate font-medium" title={gif.name}>
            {gif.name}
          </span>
          <span className="shrink-0 text-xs text-slate-500">{formatBytes(gif.sizeBytes)}</span>
        </div>
        {gif.tags.length > 0 && (
          <p className="truncate text-xs text-slate-500" title={gif.tags.join(", ")}>
            {gif.tags.join(" · ")}
          </p>
        )}
      </div>
    </Link>
  )
}

/** True when the editor for `id` just closed (see `useCloseEditor` in GifEditor.tsx). */
function isReturnFrom(state: unknown, id: string): boolean {
  return typeof state === "object" && state !== null && "focusGifId" in state
    ? state.focusGifId === id
    : false
}

function formatBytes(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`
  if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(0)} KB`
  return `${(bytes / 1_000_000).toFixed(1)} MB`
}
