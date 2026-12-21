import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  authClient,
  mockSession,
  recheckSession,
  type MockAccount,
} from "../../../test/auth-client-mock"
import { AccountsPage } from "./AccountsPage"

vi.mock("@/api/auth-client", () => import("../../../test/auth-client-mock"))

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const { listUsers, banUser, unbanUser, revokeUserSessions, removeUser } = authClient.admin

const you = account({ id: "admin-1", email: "ada@example.com", username: "ada.l", role: "admin" })
const grace = account({ id: "user-2", email: "grace@example.com", username: "grace" })

describe("AccountsPage", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mockSession.current = { data: { user: you }, isPending: false }
    answerWith([you, grace])
  })

  it("lists each account's username, email, role and status", async () => {
    const banned = account({
      id: "user-3",
      email: "bob@example.com",
      username: "bob",
      banned: true,
    })
    const older = account({ id: "user-4", email: "old@example.com", username: null, role: null })
    answerWith([you, grace, banned, older])
    renderPage()

    expect(await row("grace@example.com")).toHaveTextContent(/grace.*User.*Active/)
    expect(await row("bob@example.com")).toHaveTextContent(/bob.*User.*Banned/)
    expect(await row("old@example.com")).toHaveTextContent(/No username.*User.*Active/)
    expect(screen.getByRole("status")).toHaveTextContent("1–4 of 4")
    expect(screen.queryByRole("button", { name: "Next" })).not.toBeInTheDocument()
  })

  it("marks your own account and leads to its settings", async () => {
    renderPage()
    const own = await row("ada@example.com")
    expect(own).toHaveTextContent(/ada\.l.*You.*Admin/)
    expect(within(own).getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/settings")
    expect(within(await row("grace@example.com")).queryByRole("link")).not.toBeInTheDocument()
  })

  it("shows an account whose ban has run out as active", async () => {
    const past = new Date(Date.now() - 60_000).toISOString()
    const future = new Date(Date.now() + 60_000).toISOString()
    answerWith([
      account({ id: "a", email: "past@example.com", banned: true, banExpires: past }),
      account({ id: "b", email: "future@example.com", banned: true, banExpires: future }),
    ])
    renderPage()
    expect(await row("past@example.com")).toHaveTextContent("Active")
    expect(await row("future@example.com")).toHaveTextContent("Banned")
  })

  it("says that accounts are loading", () => {
    listUsers.mockReturnValue(new Promise(() => {}))
    renderPage()
    expect(screen.getByRole("list", { name: "Loading accounts" })).toBeInTheDocument()
  })

  it("says when there are no accounts", async () => {
    answerWith([])
    renderPage()
    expect(await screen.findByRole("heading", { name: "No accounts yet" })).toBeInTheDocument()
  })

  it("searches by email, then by username, in lowercase", async () => {
    renderPage()
    await row("grace@example.com")
    await userEvent.type(screen.getByRole("searchbox", { name: "Search accounts" }), " Grace ")
    await waitFor(() =>
      expect(lastQuery()).toMatchObject({ searchField: "email", searchValue: "grace" }),
    )

    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Search by" }), "Username")
    await waitFor(() =>
      expect(lastQuery()).toMatchObject({ filterField: "username", filterValue: "grace" }),
    )
    expect(lastQuery()).not.toHaveProperty("searchValue")
  })

  it("says when nothing matches, and clears the search", async () => {
    renderPage()
    await row("grace@example.com")
    answerWith([])
    const searchBox = screen.getByRole("searchbox", { name: "Search accounts" })
    await userEvent.type(searchBox, "nobody")
    expect(
      await screen.findByRole("heading", { name: "No accounts match “nobody”" }),
    ).toBeInTheDocument()

    answerWith([you, grace])
    await userEvent.click(screen.getByRole("button", { name: "Clear search" }))
    expect(await row("grace@example.com")).toBeInTheDocument()
    expect(searchBox).toHaveValue("")
    expect(searchBox).toHaveFocus()
  })

  it("moves between pages, and a new search starts from the first", async () => {
    answerWith([grace], 57)
    renderPage()
    await row("grace@example.com")
    expect(screen.getByRole("button", { name: "Previous" })).toHaveAttribute(
      "aria-disabled",
      "true",
    )

    await userEvent.click(screen.getByRole("button", { name: "Next" }))
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("21–40 of 57"))
    expect(lastQuery()).toMatchObject({ limit: 20, offset: 20 })
    await userEvent.click(screen.getByRole("button", { name: "Next" }))
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("41–57 of 57"))
    expect(screen.getByRole("button", { name: "Next" })).toHaveAttribute("aria-disabled", "true")

    await userEvent.type(screen.getByRole("searchbox"), "g")
    await waitFor(() => expect(lastQuery()).toMatchObject({ searchValue: "g", offset: 0 }))
  })

  it("goes to the last page when the current one no longer exists", async () => {
    answerWith([grace], 21)
    renderPage()
    await row("grace@example.com")
    answerWith([], 20)
    await userEvent.click(screen.getByRole("button", { name: "Next" }))
    await waitFor(() => expect(lastQuery()).toMatchObject({ offset: 0 }))
  })

  it.each([
    ["a refusal", { data: null, error: { status: 429, message: "Too many requests." } }],
    // Better Auth hides a failed database query behind an empty list.
    ["a hidden failure", { data: { users: [], total: 0 }, error: null }],
  ])("reports %s and tries again", async (_name, answer) => {
    listUsers.mockResolvedValue(answer)
    renderPage()
    expect(await screen.findByRole("alert")).toHaveTextContent("Accounts couldn’t be loaded.")

    answerWith([grace])
    await userEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(await row("grace@example.com")).toBeInTheDocument()
    expect(recheckSession).not.toHaveBeenCalled()
  })

  it("hides the accounts and checks the session when access is refused", async () => {
    const { queryClient } = renderPage()
    await row("grace@example.com")
    listUsers.mockResolvedValue({ data: null, error: { status: 403, message: "Not allowed" } })
    await queryClient.refetchQueries()

    expect(await screen.findByRole("alert")).toBeInTheDocument()
    expect(screen.queryByText("grace@example.com")).not.toBeInTheDocument()
    expect(recheckSession).toHaveBeenCalled()
  })

  it("keeps no account data after the screen closes", async () => {
    const { queryClient, unmount } = renderPage()
    await row("grace@example.com")
    unmount()
    await waitFor(() => expect(queryClient.getQueryCache().getAll()).toHaveLength(0))
  })

  describe("actions", () => {
    it("bans an account after confirmation, then shows its new status", async () => {
      renderPage()
      const dialog = await choose("grace", "Ban…")
      expect(dialog).toHaveAccessibleName("Ban grace?")
      expect(dialog).toHaveAccessibleDescription(
        /grace@example\.com.*links they shared keep working/,
      )
      expect(banUser).not.toHaveBeenCalled()

      answerWith([you, { ...grace, banned: true }])
      await userEvent.click(within(dialog).getByRole("button", { name: "Ban account" }))

      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument())
      expect(banUser).toHaveBeenCalledWith({ userId: "user-2" })
      expect(toast.success).toHaveBeenCalledWith("grace is banned.")
      expect(await row("grace@example.com")).toHaveTextContent("Banned")
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Actions for grace" })).toHaveFocus(),
      )
    })

    it("offers to lift the ban of a banned account", async () => {
      answerWith([{ ...grace, banned: true }])
      renderPage()
      const dialog = await choose("grace", "Unban…")
      await userEvent.click(within(dialog).getByRole("button", { name: "Unban account" }))
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith("grace can sign in again."))
      expect(unbanUser).toHaveBeenCalledWith({ userId: "user-2" })
    })

    it("signs an account out everywhere", async () => {
      renderPage()
      const dialog = await choose("grace", "Sign out everywhere…")
      await userEvent.click(within(dialog).getByRole("button", { name: "Sign out everywhere" }))
      await waitFor(() =>
        expect(toast.success).toHaveBeenCalledWith("grace is signed out everywhere."),
      )
      expect(revokeUserSessions).toHaveBeenCalledWith({ userId: "user-2" })
    })

    it("removes an account, saying what goes with it, and moves focus to the search", async () => {
      renderPage()
      const dialog = await choose("grace", "Remove account…")
      expect(dialog).toHaveAccessibleDescription(
        /permanently deletes the account and all its GIFs, and every link they shared stops working/,
      )
      answerWith([you])
      await userEvent.click(within(dialog).getByRole("button", { name: "Remove account" }))

      await waitFor(() => expect(screen.queryByText("grace@example.com")).not.toBeInTheDocument())
      expect(removeUser).toHaveBeenCalledWith({ userId: "user-2" })
      expect(toast.success).toHaveBeenCalledWith("grace was removed.")
      await waitFor(() => expect(screen.getByRole("searchbox")).toHaveFocus())
    })

    it("does nothing when cancelled", async () => {
      renderPage()
      const dialog = await choose("grace", "Remove account…")
      await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }))
      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument())
      expect(removeUser).not.toHaveBeenCalled()
      expect(screen.getByText("grace@example.com")).toBeInTheDocument()
    })

    it("sends one request however often it is confirmed, and stays open meanwhile", async () => {
      banUser.mockReturnValue(new Promise(() => {}))
      renderPage()
      const dialog = await choose("grace", "Ban…")
      await userEvent.dblClick(within(dialog).getByRole("button", { name: "Ban account" }))
      await userEvent.click(within(dialog).getByRole("button", { name: "Banning…" }))
      await userEvent.keyboard("{Escape}")

      expect(banUser).toHaveBeenCalledTimes(1)
      expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled()
      expect(screen.getByRole("alertdialog")).toBeInTheDocument()
    })

    it("explains a refused action, keeps the status and can be tried again", async () => {
      banUser.mockResolvedValueOnce({ data: null, error: { status: 400, message: "Not today." } })
      renderPage()
      const dialog = await choose("grace", "Ban…")
      await userEvent.click(within(dialog).getByRole("button", { name: "Ban account" }))

      expect(await within(dialog).findByRole("alert")).toHaveTextContent("Not today.")
      // The open dialog hides the list from assistive technology, and so from role queries.
      const list = screen.getByRole("list", { name: "Accounts", hidden: true })
      expect(within(list).getByText("grace@example.com").closest("li")).toHaveTextContent("Active")
      expect(toast.success).not.toHaveBeenCalled()

      await userEvent.click(within(dialog).getByRole("button", { name: "Ban account" }))
      await waitFor(() => expect(toast.success).toHaveBeenCalled())
    })

    it("explains that an account is already gone and takes it off the list", async () => {
      removeUser.mockResolvedValue({
        data: null,
        error: { status: 404, code: "USER_NOT_FOUND", message: "User not found" },
      })
      renderPage()
      const dialog = await choose("grace", "Remove account…")
      answerWith([you])
      await userEvent.click(within(dialog).getByRole("button", { name: "Remove account" }))

      expect(await within(dialog).findByRole("alert")).toHaveTextContent(
        "This account no longer exists.",
      )
      expect(within(dialog).queryByRole("button", { name: "Remove account" })).toBeNull()
      await waitFor(() => expect(screen.queryByText("grace")).not.toBeInTheDocument())
    })

    it("checks the session when an action is refused for lack of access", async () => {
      banUser.mockResolvedValue({ data: null, error: { status: 403, message: "Not allowed" } })
      renderPage()
      const dialog = await choose("grace", "Ban…")
      await userEvent.click(within(dialog).getByRole("button", { name: "Ban account" }))
      await waitFor(() => expect(recheckSession).toHaveBeenCalled())
    })

    it("points out that the account is an admin", async () => {
      answerWith([you, { ...grace, role: "admin" }])
      renderPage()
      expect(await choose("grace", "Ban…")).toHaveAccessibleDescription(/This account is an admin/)
    })

    it("offers no actions on your own account", async () => {
      renderPage()
      expect(within(await row("ada@example.com")).queryByRole("button")).not.toBeInTheDocument()
    })
  })
})

/** Picks an action from an account's menu and returns the confirmation. */
async function choose(name: string, item: string): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole("button", { name: `Actions for ${name}` }))
  await userEvent.click(await screen.findByRole("menuitem", { name: item }))
  return screen.findByRole("alertdialog")
}

function renderPage() {
  // The hook sets its own retries; without a delay, the tests don't wait for them.
  const queryClient = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })
  const result = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AccountsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { queryClient, unmount: result.unmount }
}

function account(overrides: Partial<MockAccount>): MockAccount {
  const username = overrides.username === undefined ? "someone" : overrides.username
  return {
    id: "user",
    email: "someone@example.com",
    username,
    displayUsername: username,
    role: "user",
    banned: false,
    banExpires: null,
    ...overrides,
  }
}

function answerWith(users: MockAccount[], total = users.length) {
  listUsers.mockResolvedValue({ data: { users, total, limit: 20 }, error: null })
}

function lastQuery() {
  return listUsers.mock.lastCall?.[0].query
}

async function row(email: string): Promise<HTMLElement> {
  const list = await screen.findByRole("list", { name: "Accounts" })
  const match = within(list)
    .getAllByRole("listitem")
    .find((item) => within(item).queryByText(email))
  if (!match) throw new Error(`No row for ${email}.`)
  return match
}
