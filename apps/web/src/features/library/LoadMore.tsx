import { LoaderCircleIcon } from "lucide-react"
import { useEffect, useEffectEvent, useRef } from "react"
import { describeError } from "../../api/describe-error"
import { Button } from "@/components/ui/button"

type LoadMoreProps = {
  isLoading: boolean
  /** The last attempt failed; loading waits for "Try again" instead of retrying by itself. */
  error: Error | null
  onLoadMore: () => void
}

/**
 * Loads the next page of GIFs as the user scrolls near the end, a little ahead of time. It is a
 * real button too, for keyboard users and for browsers without `IntersectionObserver`.
 */
export function LoadMore({ isLoading, error, onLoadMore }: LoadMoreProps) {
  const button = useRef<HTMLButtonElement>(null)
  const loadWhenNear = useEffectEvent(onLoadMore)
  const watching = !isLoading && !error

  // Starts watching again after each page, so a screen that still isn't full loads another.
  useEffect(() => {
    const target = button.current
    if (!watching || !target || typeof IntersectionObserver === "undefined") return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadWhenNear()
      },
      { rootMargin: "1000px 0px" },
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [watching])

  if (error) {
    return (
      <div role="alert" className="mt-6 flex flex-col items-center gap-3 text-center text-sm">
        <p>
          <span className="font-medium">Couldn’t load more GIFs.</span> {describeError(error)}
        </p>
        <Button variant="outline" onClick={onLoadMore}>
          Try again
        </Button>
      </div>
    )
  }

  return (
    <div className="mt-6 flex justify-center">
      {/* aria-disabled rather than disabled, so a keyboard user keeps focus while it loads. */}
      <Button
        ref={button}
        variant="outline"
        aria-disabled={isLoading}
        onClick={() => !isLoading && onLoadMore()}
      >
        {isLoading && <LoaderCircleIcon aria-hidden className="animate-spin" />}
        {isLoading ? "Loading more GIFs…" : "Load more GIFs"}
      </Button>
    </div>
  )
}
