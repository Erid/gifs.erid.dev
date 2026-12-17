import { hydrate } from "@tanstack/react-query"
import { createRoot, hydrateRoot } from "react-dom/client"
import { BrowserRouter } from "react-router"
import "./index.css"
import { AppProviders, createQueryClient } from "./app"
import { AppRoutes } from "./routes"

const root = document.getElementById("root")
if (!root) throw new Error("Missing #root element.")

const queryClient = createQueryClient()
const app = (
  <AppProviders queryClient={queryClient}>
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  </AppProviders>
)

// The web Worker renders share pages on the server and embeds the data it used. Seed the cache
// with it and take over that markup; every other page starts empty.
const serverState = document.getElementById("ssr-state")
if (serverState?.textContent) {
  hydrate(queryClient, JSON.parse(serverState.textContent))
  hydrateRoot(root, app)
} else {
  createRoot(root).render(app)
}
