import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { BrowserRouter } from "react-router"
import { Toaster } from "@/components/ui/sonner"
import "./index.css"
import { ThemeProvider } from "./features/theme/ThemeProvider"
import { AppRoutes } from "./routes"

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Reuse cached data for 30 seconds when moving between screens.
      staleTime: 30_000,
      retry: 1,
    },
  },
})

const root = document.getElementById("root")
if (!root) throw new Error("Missing #root element.")

createRoot(root).render(
  <StrictMode>
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </QueryClientProvider>
      <Toaster position="top-center" />
    </ThemeProvider>
  </StrictMode>,
)
