import { useOutletContext } from "react-router"
import type { GifItem } from "@/api/gif-queries"

/** What the library offers the editor route rendered in its `<Outlet />`. */
export type LibraryOutlet = {
  /** The GIF shown after `gifId` (or before it, if it is last), for focus after a deletion. */
  neighbourOf: (gifId: string) => string | null
  /** Hides the GIF and deletes it once the undo window ends. */
  deleteGif: (gif: GifItem) => void
}

/** The library's outlet context; undefined when the editor is rendered on its own (tests). */
export function useLibraryOutlet(): LibraryOutlet | undefined {
  return useOutletContext<LibraryOutlet | undefined>()
}

/**
 * Router state the library reads when the editor closes: which card takes focus back, or the
 * Upload button when the last GIF was deleted.
 */
export type ReturnFocus = { focusGifId: string } | { focusUpload: true }

export function returnFocusOf(state: unknown): Partial<{ focusGifId: string; focusUpload: true }> {
  return typeof state === "object" && state !== null ? state : {}
}
