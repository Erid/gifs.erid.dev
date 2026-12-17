import { useSyncExternalStore } from "react"

/** Whether the browser thinks it is online. It can't see a dead server, only a missing network. */
export function useOnlineStatus(): boolean {
  // Server renders assume online; the browser corrects it straight after hydrating.
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  )
}

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange)
  window.addEventListener("offline", onChange)
  return () => {
    window.removeEventListener("online", onChange)
    window.removeEventListener("offline", onChange)
  }
}
