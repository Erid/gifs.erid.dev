import { gifContentUrl, type GifItem } from "../../api/gifs"

type GifGridProps = {
  gifs: GifItem[] | undefined
  isPending: boolean
  error: Error | null
  onRetry: () => void
}

/** The user's GIFs, with distinct loading, failure and empty states. */
export function GifGrid({ gifs, isPending, error, onRetry }: GifGridProps) {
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
    <ul aria-label="Your GIFs" className={gridClass}>
      {gifs.map((gif) => (
        <li key={gif.id}>
          <GifCard gif={gif} />
        </li>
      ))}
    </ul>
  )
}

const gridClass = "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4"

function GifCard({ gif }: { gif: GifItem }) {
  return (
    <figure className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <img
        src={gifContentUrl(gif.id)}
        alt={gif.name}
        loading="lazy"
        className="aspect-square w-full bg-slate-100 object-cover"
      />
      <figcaption className="flex items-baseline justify-between gap-2 px-3 py-2 text-sm">
        <span className="truncate font-medium" title={gif.name}>
          {gif.name}
        </span>
        <span className="shrink-0 text-xs text-slate-500">{formatBytes(gif.sizeBytes)}</span>
      </figcaption>
    </figure>
  )
}

function formatBytes(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`
  if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(0)} KB`
  return `${(bytes / 1_000_000).toFixed(1)} MB`
}
