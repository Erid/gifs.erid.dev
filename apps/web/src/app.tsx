import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { StrictMode, type ReactNode } from "react"
import { Toaster } from "@/components/ui/sonner"
import { ThemeProvider } from "./features/theme/ThemeProvider"

/** One cache per browser tab, and one per server render, with the same defaults. */
export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Reuse cached data for 30 seconds when moving between screens.
        staleTime: 30_000,
        retry: 1,
      },
    },
  })
}

/**
 * What surrounds every screen, in the browser (main.tsx) and when the web Worker renders the share
 * page (features/share/render-share-page.tsx). `children` is the router with the routes, which
 * differs between the two.
 */
export function AppProviders({
  queryClient,
  children,
}: {
  queryClient: QueryClient
  children: ReactNode
}) {
  return (
    <StrictMode>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
        <Toaster position="top-center" />
      </ThemeProvider>
    </StrictMode>
  )
}
