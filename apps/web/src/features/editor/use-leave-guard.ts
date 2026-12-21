import { useCallback, useEffect, useRef } from "react"
import { useBeforeUnload, useBlocker } from "react-router"

type LeaveGuardOptions = {
  hasEdits: boolean
  isSaving: boolean
}

/**
 * Holds every way out of the editor while something could be lost: closing it, following a link
 * and browser Back are all navigations. Edits wait for a decision (`isAsking`). A save in flight
 * just keeps the editor open, as its result decides whether it closes. Reloading or closing the tab
 * shows the browser's own warning.
 */
export function useLeaveGuard({ hasEdits, isSaving }: LeaveGuardOptions) {
  const isHolding = hasEdits || isSaving
  const isLeavingFreely = useRef(false)

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isHolding &&
      !isLeavingFreely.current &&
      // A search updating `?q=` behind the dialog doesn't leave the editor.
      currentLocation.pathname !== nextLocation.pathname,
  )

  // Forget an attempt to leave during a save, so a failure doesn't bring up the question later.
  useEffect(() => {
    if (isSaving && blocker.state === "blocked") blocker.reset()
  }, [isSaving, blocker])

  useBeforeUnload(
    useCallback(
      (event) => {
        if (isHolding) event.preventDefault()
      },
      [isHolding],
    ),
  )

  return {
    /** Someone tried to leave with unsaved edits; answer with `stay` or `leave`. */
    isAsking: blocker.state === "blocked" && !isSaving,
    stay: () => blocker.reset?.(),
    /** Continues to wherever they were going. */
    leave: () => blocker.proceed?.(),
    /** Lets the next navigation through: the edits were saved, or the GIF was deleted. */
    leaveFreely: () => {
      isLeavingFreely.current = true
    },
  }
}
