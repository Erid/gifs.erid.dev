import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router"
import { Toaster } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { json, stubApi, type ApiCall } from "../../../test/api-stub"
import { authClient, mockSession } from "../../../test/auth-client-mock"
import { gifItem } from "../../../test/fixtures"
import { LibraryPage } from "./LibraryPage"

vi.mock("../auth/auth-client", () => import("../../../test/auth-client-mock"))

const gif = gifItem({ id: "gif-1", name: "party.gif" })

describe("LibraryPage deletes", () => {
  let calls: ApiCall[]

  beforeEach(() => {
    mockSession.current = {
      data: { user: { id: "user-1", email: "ada@example.com" } },
      isPending: false,
    }
    calls = stubApi((call) =>
      call.method === "DELETE" ? new Response(null, { status: 204 }) : json({ items: [gif] }),
    )
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it("hides a GIF at once and brings it back on Undo, without sending anything", async () => {
    renderPage()
    await deleteFromMenu("party.gif")

    expect(screen.queryByRole("link", { name: /party\.gif/ })).not.toBeInTheDocument()
    await vi.waitFor(() =>
      expect(screen.getByRole("button", { name: "Upload GIFs" })).toHaveFocus(),
    )

    await userEvent.click(await screen.findByRole("button", { name: "Undo" }))
    expect(await screen.findByRole("link", { name: /party\.gif/ })).toBeInTheDocument()
    expect(calls.some((call) => call.method === "DELETE")).toBe(false)
  })

  it("sends a pending delete before signing out, while the session still exists", async () => {
    let deletedFirst: boolean | undefined
    authClient.signOut.mockImplementation(async () => {
      deletedFirst = calls.some((call) => call.method === "DELETE" && call.path === "/gifs/gif-1")
      return { data: { success: true }, error: null }
    })
    renderPage()
    await deleteFromMenu("party.gif")

    await userEvent.click(screen.getByRole("button", { name: /Account menu/ }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Sign out" }))

    await vi.waitFor(() => expect(authClient.signOut).toHaveBeenCalled())
    expect(deletedFirst).toBe(true)
  })
})

async function deleteFromMenu(name: string) {
  const card = (await screen.findByRole("link", { name: new RegExp(name) })).closest("li")!
  await userEvent.click(within(card).getByRole("button", { name: `More actions for ${name}` }))
  await userEvent.click(await screen.findByRole("menuitem", { name: "Delete" }))
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <LibraryPage />
        <Toaster />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
