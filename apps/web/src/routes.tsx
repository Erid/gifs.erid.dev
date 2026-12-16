import type { ReactNode } from "react"
import { Link, Navigate, Outlet, Route, Routes, useLocation } from "react-router"
import { OfflineBanner } from "./components/OfflineBanner"
import { AuthPage } from "./features/auth/AuthPage"
import { useSessionStatus } from "./features/auth/use-session-status"
import { GifEditor } from "./features/editor/GifEditor"
import { LibraryPage } from "./features/library/LibraryPage"

/** Every screen in the app. Public share links are served by the API, not here. */
export function AppRoutes() {
  return (
    <>
      <OfflineBanner />
      <Routes>
        <Route
          path="/sign-in"
          element={
            <RedirectIfSignedIn>
              <AuthPage />
            </RedirectIfSignedIn>
          }
        />
        <Route element={<RequireSession />}>
          <Route path="/" element={<LibraryPage />}>
            <Route path="gifs/:id" element={<GifEditor />} />
          </Route>
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  )
}

/** Layout route: renders its children only with a session, otherwise sends the visitor to sign in. */
function RequireSession() {
  const status = useSessionStatus()
  const location = useLocation()

  if (status === "loading") return <FullPageMessage>Loading…</FullPageMessage>
  if (status === "signed-out") {
    const from = `${location.pathname}${location.search}`
    return <Navigate to="/sign-in" replace state={{ from }} />
  }
  return <Outlet />
}

function RedirectIfSignedIn({ children }: { children: ReactNode }) {
  const status = useSessionStatus()
  if (status === "loading") return <FullPageMessage>Loading…</FullPageMessage>
  if (status === "signed-in") return <Navigate to="/" replace />
  return children
}

function NotFoundPage() {
  return (
    <FullPageMessage>
      <p>This page doesn't exist.</p>
      <Link to="/" className="mt-2 inline-block font-medium text-primary hover:underline">
        Go to your library
      </Link>
    </FullPageMessage>
  )
}

function FullPageMessage({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-4 text-center text-muted-foreground">
      {children}
    </main>
  )
}
