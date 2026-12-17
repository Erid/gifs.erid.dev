import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useState, useSyncExternalStore } from "react"
import { toast } from "sonner"
import { describeError } from "../../api/describe-error"
import { forgetDeletedGif, sendDeleteGif } from "../../api/gif-mutations"
import type { GifItem } from "@/api/gif-queries"
import { createDeferredDeletes, UNDO_WINDOW_MS } from "./deferred-deletes"

/**
 * Deletes GIFs after an undo window. Each delete hides the GIF at once and shows a toast with
 * Undo; the request goes out when the window ends, or straight away when the page closes or
 * unmounts (on sign-out, call `flush` first, while the session still exists).
 */
export function useDeferredDeletes(userId: string) {
  const queryClient = useQueryClient()
  const [deletes] = useState(() =>
    createDeferredDeletes<GifItem>({
      send: sendDeleteGif,
      onSent: (gif) => {
        toast.dismiss(toastId(gif))
        forgetDeletedGif(queryClient, userId, gif.id)
      },
      onFailed: (gif, error) => {
        toast.dismiss(toastId(gif))
        toast.error(`Couldn’t delete “${gif.name}”`, { description: describeError(error) })
      },
    }),
  )
  const pending = useSyncExternalStore(deletes.subscribe, deletes.getPending)

  useEffect(() => {
    const flushNow = () => void deletes.flush({ keepalive: true })
    window.addEventListener("pagehide", flushNow)
    return () => {
      window.removeEventListener("pagehide", flushNow)
      flushNow()
    }
  }, [deletes])

  function deleteGif(gif: GifItem) {
    deletes.schedule(gif)
    toast(`Deleted “${gif.name}”`, {
      id: toastId(gif),
      duration: UNDO_WINDOW_MS,
      action: {
        label: "Undo",
        onClick: () => {
          // The GIF reappears where it was. Sonner then returns focus to where it was before
          // the toast was reached.
          if (!deletes.undo(gif.id)) toast.info(`“${gif.name}” was already deleted`)
        },
      },
    })
  }

  return {
    /** Ids of GIFs to leave out of the library while their delete is pending. */
    pending,
    deleteGif,
    flush: () => deletes.flush({ keepalive: false }),
  }
}

function toastId(gif: GifItem) {
  return `delete-${gif.id}`
}
