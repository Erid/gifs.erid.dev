import type { ReactNode } from "react"

/** A page with nothing but a centred message: still loading, not found or failed to load. */
export function FullPageMessage({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-4 text-center text-muted-foreground">
      {children}
    </main>
  )
}
