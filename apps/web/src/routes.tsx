import { useEffect, type ReactNode } from "react"
import { Link, Navigate, Outlet, Route, Routes, useLocation } from "react-router"
import { FullPageMessage } from "./components/FullPageMessage"
import { LazyScreen } from "./components/LazyScreen"
import { OfflineBanner } from "./components/OfflineBanner"
import { AuthPage } from "./features/auth/AuthPage"
import { ForgotPasswordPage } from "./features/auth/ForgotPasswordPage"
import { ResetPasswordPage } from "./features/auth/ResetPasswordPage"
import { isAdmin } from "./features/auth/is-admin"
import { useCurrentUser } from "./features/auth/use-current-user"
import { useSessionStatus } from "./features/auth/use-session-status"
import { useVerifiedNotice } from "./features/auth/use-verified-notice"
import { VerifyEmailBanner } from "./features/auth/VerifyEmailBanner"
import { SharePage } from "./features/share/SharePage"
import { onDemand } from "./lib/on-demand"

// The screens behind a session load on demand, so signing in or opening a share link doesn't
// download them. The share page must stay a plain import: the Worker renders it to a string, which
// can't wait for code to load.
const library = onDemand(() => import("./features/library/library-screens"))
const LibraryPage = library.screen((module) => module.LibraryPage)
const GifEditor = library.screen((module) => module.GifEditor)
const settings = onDemand(() => import("./features/settings/SettingsPage"))
const SettingsPage = settings.screen((module) => module.SettingsPage)
const admin = onDemand(() => import("./features/admin/AccountsPage"))
const AccountsPage = admin.screen((module) => module.AccountsPage)

/** Every screen in the app, including the public share page. */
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
        {/* Open whether or not someone is signed in: the email links can arrive on any device. */}
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        {/* Public: whoever holds the link sees the GIF, signed in or not. */}
        <Route path="/s/:token" element={<SharePage />} />
        <Route element={<RequireSession />}>
          <Route
            path="/"
            element={
              <LazyScreen key="library">
                <LibraryPage />
              </LazyScreen>
            }
          >
            <Route path="gifs/:id" element={<GifEditor />} />
          </Route>
          <Route
            path="/settings"
            element={
              <LazyScreen key="settings">
                <SettingsPage />
              </LazyScreen>
            }
          />
          <Route element={<RequireAdmin />}>
            <Route
              path="/admin/accounts"
              element={
                <LazyScreen key="admin">
                  <AccountsPage />
                </LazyScreen>
              }
            />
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
  usePreloadedScreen(location.pathname, status === "loading")

  if (status === "loading") return <FullPageMessage>Loading…</FullPageMessage>
  if (status === "signed-out") {
    const from = `${location.pathname}${location.search}`
    return <Navigate to="/sign-in" replace state={{ from }} />
  }
  return <SignedInShell />
}

/**
 * Fetches the screen's code while the session check runs, so a returning visitor doesn't wait for
 * one and then the other.
 */
function usePreloadedScreen(pathname: string, isWaiting: boolean) {
  useEffect(() => {
    if (!isWaiting) return
    if (pathname.startsWith("/settings")) settings.preload()
    else library.preload()
  }, [pathname, isWaiting])
}

/**
 * Layout route inside `RequireSession`: anyone but an admin sees the same page as for an unknown
 * address. Losing the role unmounts the screen as soon as the session is checked again.
 */
function RequireAdmin() {
  return isAdmin(useCurrentUser()) ? <Outlet /> : <NotFoundPage />
}

/** What every signed-in screen shares above its own content. */
function SignedInShell() {
  const user = useCurrentUser()
  const canManageAccounts = isAdmin(user)
  useVerifiedNotice()
  // Once signed in, have every screen ready, so moving between them doesn't stop to load.
  useEffect(() => {
    library.preload()
    settings.preload()
    if (canManageAccounts) admin.preload()
  }, [canManageAccounts])
  return (
    <>
      {!user.emailVerified && <VerifyEmailBanner email={user.email} />}
      <Outlet />
    </>
  )
}

function RedirectIfSignedIn({ children }: { children: ReactNode }) {
  const status = useSessionStatus()
  // The library comes next, so fetch it while the person fills in the form.
  useEffect(() => {
    if (status === "signed-out") library.preload()
  }, [status])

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
