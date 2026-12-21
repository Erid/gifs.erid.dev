import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useLocation } from "react-router"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { authClient, mockSession } from "../test/auth-client-mock"
import { TestRouter } from "../test/TestRouter"
import { AppRoutes } from "./routes"

vi.mock("@/api/auth-client", () => import("../test/auth-client-mock"))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
vi.mock("@/api/gif-queries", () => ({
  useGifs: () => ({ data: [], isPending: false, error: null, refetch: vi.fn() }),
  useGif: (_userId: string, id: string) => ({
    data: { id, name: "party.gif", tags: [], sizeBytes: 1, createdAt: "", isShared: false },
    isPending: false,
    error: null,
  }),
  gifContentUrl: (id: string) => id,
}))

const signedIn = {
  user: {
    id: "user-1",
    email: "ada@example.com",
    emailVerified: true,
    username: "ada.l",
    displayUsername: "Ada.L",
  },
}
const signedInAdmin = { user: { ...signedIn.user, role: "admin" } }
const unverified = { user: { ...signedIn.user, emailVerified: false } }

describe("routes", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockSession.current = { data: null, isPending: false }
  })

  it("sends signed-out visitors from the library to sign in", () => {
    renderAt("/")
    expect(screen.getByRole("heading", { name: "Sign in to Loopshelf" })).toBeInTheDocument()
  })

  it("sends signed-in users from sign-in to their library", async () => {
    mockSession.current = { data: signedIn, isPending: false }
    renderAt("/sign-in")
    // The header names the user by username; the email stays off screen.
    expect(await screen.findByText("Ada.L")).toBeInTheDocument()
    expect(screen.queryByText(/ada@example\.com/)).not.toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "No GIFs yet" })).toBeInTheDocument()
  })

  it("waits while the session is restored", () => {
    mockSession.current = { data: null, isPending: true }
    renderAt("/")
    expect(screen.getByText("Loading…")).toBeInTheDocument()
  })

  it("keeps the sign-in form mounted during background session checks", async () => {
    const { rerender } = renderAt("/sign-in", true)
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com")

    // Better Auth flags a re-check as pending while signed out; the form must survive it.
    mockSession.current = { data: null, isPending: true }
    rerender()

    expect(screen.getByLabelText("Email")).toHaveValue("ada@example.com")
  })

  it("sends an expired session to sign in, even with unsaved edits", async () => {
    mockSession.current = { data: signedIn, isPending: false }
    const { rerender } = renderAt("/gifs/gif-1", true)
    await userEvent.type(await screen.findByLabelText("Name"), "!")

    mockSession.current = { data: null, isPending: false }
    rerender()

    expect(await screen.findByRole("heading", { name: "Sign in to Loopshelf" })).toBeInTheDocument()
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  })

  it("clears cached data on sign-out", async () => {
    mockSession.current = { data: signedIn, isPending: false }
    const queryClient = renderAt("/")
    queryClient.setQueryData(["user", "user-1", "gifs"], ["cached"])

    await userEvent.click(await screen.findByRole("button", { name: /Account menu/ }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Sign out" }))

    expect(authClient.signOut).toHaveBeenCalled()
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0)
  })

  it("opens the editor over the library at /gifs/:id", async () => {
    mockSession.current = { data: signedIn, isPending: false }
    renderAt("/gifs/7f1c0c3e-0000-4000-8000-000000000001")
    expect(await screen.findByRole("dialog", { name: "Edit GIF" })).toBeInTheDocument()
    expect(screen.getByLabelText("Name")).toHaveValue("party.gif")
    expect(screen.getByText("Ada.L")).toBeInTheDocument()
  })

  it("asks unverified users to confirm their email, and nobody else", () => {
    mockSession.current = { data: unverified, isPending: false }
    renderAt("/")
    expect(screen.getByRole("complementary", { name: "Email confirmation" })).toBeInTheDocument()
  })

  it("leaves verified users without the banner", () => {
    mockSession.current = { data: signedIn, isPending: false }
    renderAt("/")
    expect(screen.queryByRole("complementary", { name: "Email confirmation" })).toBeNull()
  })

  it("confirms a followed verification link once and tidies the address", async () => {
    mockSession.current = { data: signedIn, isPending: false }
    renderAt("/?verified=1&q=cats")
    expect(toast.success).toHaveBeenCalledWith("Email confirmed. Thanks!", { id: "email-verified" })
    expect(await screen.findByTestId("location")).toHaveTextContent(/^\/\?q=cats$/)
  })

  it("explains a bad verification link", () => {
    mockSession.current = { data: unverified, isPending: false }
    renderAt("/?verified=1&error=INVALID_TOKEN")
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining("expired or was already used"),
      {
        id: "email-verified",
      },
    )
  })

  it("opens the password pages whether or not someone is signed in", () => {
    mockSession.current = { data: signedIn, isPending: false }
    renderAt("/forgot-password")
    expect(screen.getByRole("heading", { name: "Reset your password" })).toBeInTheDocument()
  })

  it("opens settings from the account menu", async () => {
    mockSession.current = { data: signedIn, isPending: false }
    renderAt("/")
    await userEvent.click(await screen.findByRole("button", { name: /Account menu/ }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Settings" }))
    expect(await screen.findByRole("heading", { name: "Settings" })).toBeInTheDocument()
  })

  it("opens account management from an admin's account menu", async () => {
    mockSession.current = { data: signedInAdmin, isPending: false }
    renderAt("/")
    await userEvent.click(await screen.findByRole("button", { name: /Account menu/ }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Manage accounts" }))
    expect(await screen.findByRole("heading", { name: "Manage accounts" })).toBeInTheDocument()
  })

  it("hides account management from everyone else, also at its address", async () => {
    mockSession.current = { data: signedIn, isPending: false }
    renderAt("/admin/accounts")
    expect(screen.getByText("This page doesn't exist.")).toBeInTheDocument()

    await userEvent.click(screen.getByRole("link", { name: "Go to your library" }))
    await userEvent.click(await screen.findByRole("button", { name: /Account menu/ }))
    expect(await screen.findByRole("menuitem", { name: "Settings" })).toBeInTheDocument()
    expect(screen.queryByRole("menuitem", { name: "Manage accounts" })).not.toBeInTheDocument()
  })

  it("sends signed-out visitors from account management to sign in", () => {
    renderAt("/admin/accounts")
    expect(screen.getByRole("heading", { name: "Sign in to Loopshelf" })).toBeInTheDocument()
  })

  it("closes account management when the admin role is lost", async () => {
    mockSession.current = { data: signedInAdmin, isPending: false }
    const { rerender } = renderAt("/admin/accounts", true)
    expect(await screen.findByRole("heading", { name: "Manage accounts" })).toBeInTheDocument()

    mockSession.current = { data: signedIn, isPending: false }
    rerender()

    expect(screen.getByText("This page doesn't exist.")).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Manage accounts" })).not.toBeInTheDocument()
  })

  it("shows a not-found page for unknown paths", () => {
    renderAt("/nowhere")
    expect(screen.getByText("This page doesn't exist.")).toBeInTheDocument()
  })
})

function renderAt(path: string): QueryClient
function renderAt(
  path: string,
  withRerender: true,
): { queryClient: QueryClient; rerender: () => void }
function renderAt(path: string, withRerender = false) {
  const queryClient = new QueryClient()
  const tree = () => (
    <QueryClientProvider client={queryClient}>
      <TestRouter initialEntries={[path]}>
        <AppRoutes />
        <LocationProbe />
      </TestRouter>
    </QueryClientProvider>
  )
  const result = render(tree())
  const rerender = () => result.rerender(tree())
  return withRerender ? { queryClient, rerender } : queryClient
}

/** Shows the current address, so tests can see the URL the app moved to. */
function LocationProbe() {
  const location = useLocation()
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>
}
