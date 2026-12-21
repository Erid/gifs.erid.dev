import { hydrate } from "@tanstack/react-query"
import { createRoot, hydrateRoot } from "react-dom/client"
import { createBrowserRouter } from "react-router"
import { RouterProvider } from "react-router/dom"
import "./index.css"
import { AppProviders, createQueryClient } from "./app"
import { AppRoutes } from "./routes"

const root = document.getElementById("root")
if (!root) throw new Error("Missing #root element.")

const queryClient = createQueryClient()
// One route for every path: `AppRoutes` declares the screens, for this router and for the share
// page's server render. Unlike `BrowserRouter`, this router lets the editor intercept browser Back.
const router = createBrowserRouter([{ path: "*", element: <AppRoutes /> }])
const app = (
  <AppProviders queryClient={queryClient}>
    <RouterProvider router={router} />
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
