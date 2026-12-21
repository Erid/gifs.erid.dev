import { TriangleAlertIcon } from "lucide-react"
import { Component, Suspense, type ReactNode } from "react"
import { FullPageMessage } from "./FullPageMessage"
import { StateMessage } from "./StateMessage"
import { Button } from "@/components/ui/button"

/**
 * Wraps a screen whose code loads on demand (`onDemand` in routes.tsx): a loading page until it
 * arrives, and a way to recover if it can't be loaded or crashes. Give each screen its own `key`.
 * Without one, React keeps showing the previous screen while the next one loads, and a failure
 * would stay on screen after moving elsewhere.
 */
export function LazyScreen({ children }: { children: ReactNode }) {
  return (
    <ScreenErrorBoundary>
      <Suspense fallback={<FullPageMessage>Loading…</FullPageMessage>}>{children}</Suspense>
    </ScreenErrorBoundary>
  )
}

/** A class, because React has no hook for catching errors. */
class ScreenErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override render() {
    return this.state.failed ? <ScreenFailed /> : this.props.children
  }
}

/**
 * Reloads the whole page rather than importing again: browsers can remember a failed import, and
 * after a deploy only a fresh index.html names the files that exist now.
 */
function ScreenFailed() {
  return (
    <FullPageMessage>
      <StateMessage
        role="alert"
        tone="destructive"
        icon={<TriangleAlertIcon />}
        title="This page couldn’t be loaded."
        description="Reload the page to try again. If that doesn’t help, check your connection."
        action={
          <Button variant="outline" onClick={() => window.location.reload()}>
            Reload
          </Button>
        }
      />
    </FullPageMessage>
  )
}
