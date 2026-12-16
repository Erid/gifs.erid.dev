import { WifiOffIcon } from "lucide-react"
import { useOnlineStatus } from "@/lib/use-online-status"

/** A slim bar across the top of every screen while the browser is offline. */
export function OfflineBanner() {
  const online = useOnlineStatus()
  // Always rendered, so screen readers announce the change when the text appears.
  return (
    <div role="status">
      {!online && (
        <p className="flex items-center justify-center gap-2 bg-foreground px-4 py-2 text-center text-sm text-background">
          <WifiOffIcon aria-hidden className="size-4 shrink-0" />
          You’re offline. Uploads will wait, and changes won’t save until you reconnect.
        </p>
      )}
    </div>
  )
}
