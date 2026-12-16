import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter, Route, Routes } from "react-router"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { authClient, mockSession, recheckSession } from "../../../test/auth-client-mock"
import { SettingsPage } from "./SettingsPage"

vi.mock("../auth/auth-client", () => import("../../../test/auth-client-mock"))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const user = {
  id: "user-1",
  email: "ada@example.com",
  emailVerified: true,
  username: "ada.l",
  displayUsername: "Ada.L",
}

const chromeOnMac =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36"
const safariOnIphone =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 Version/19.1 Safari/604.1"

describe("SettingsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockSession.current = { data: { user, session: { token: "this-device" } }, isPending: false }
    authClient.listSessions.mockResolvedValue({
      data: [
        device("this-device", chromeOnMac, "2026-12-16T10:00:00Z"),
        device("phone", safariOnIphone, "2026-12-15T10:00:00Z"),
      ],
      error: null,
    })
  })

  describe("profile", () => {
    it("saves a new username", async () => {
      renderPage()
      const field = screen.getByLabelText("Username")
      expect(field).toHaveValue("Ada.L")
      expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()

      await userEvent.clear(field)
      await userEvent.type(field, "Ada.Lovelace")
      await userEvent.click(screen.getByRole("button", { name: "Save" }))

      expect(authClient.updateUser).toHaveBeenCalledWith({ username: "Ada.Lovelace" })
      expect(recheckSession).toHaveBeenCalled()
      expect(toast.success).toHaveBeenCalledWith("Username saved")
    })

    it("puts a taken username on the field", async () => {
      authClient.updateUser.mockResolvedValueOnce({
        data: null,
        error: { code: "USERNAME_IS_ALREADY_TAKEN", message: "Username is already taken." },
      })
      renderPage()
      await userEvent.clear(screen.getByLabelText("Username"))
      await userEvent.type(screen.getByLabelText("Username"), "grace")
      await userEvent.click(screen.getByRole("button", { name: "Save" }))

      expect(await screen.findByText("That username is taken. Try another.")).toBeVisible()
      expect(screen.getByLabelText("Username")).toHaveFocus()
    })

    it("suggests the email's first part to accounts from before usernames", () => {
      const older = { ...user, username: null, displayUsername: null }
      mockSession.current = { data: { user: older, session: { token: "t" } }, isPending: false }
      renderPage()
      expect(screen.getByLabelText("Username")).toHaveValue("ada")
      expect(screen.getByRole("button", { name: "Save" })).toBeEnabled()
    })
  })

  describe("password", () => {
    it("changes the password and signs out other devices", async () => {
      renderPage()
      await userEvent.type(screen.getByLabelText("Current password"), "old-horse-1")
      await userEvent.type(screen.getByLabelText("New password"), "new-horse-22")
      await userEvent.click(screen.getByRole("button", { name: "Change password" }))

      expect(authClient.changePassword).toHaveBeenCalledWith({
        currentPassword: "old-horse-1",
        newPassword: "new-horse-22",
        revokeOtherSessions: true,
      })
      expect(toast.success).toHaveBeenCalledWith("Password changed. Other devices were signed out.")
      expect(screen.getByLabelText("Current password")).toHaveValue("")
    })

    it("marks a wrong current password", async () => {
      authClient.changePassword.mockResolvedValueOnce({
        data: null,
        error: { code: "INVALID_PASSWORD", message: "Invalid password" },
      })
      renderPage()
      await userEvent.type(screen.getByLabelText("Current password"), "not-it")
      await userEvent.type(screen.getByLabelText("New password"), "new-horse-22")
      await userEvent.click(screen.getByRole("button", { name: "Change password" }))

      const current = screen.getByLabelText("Current password")
      expect(current).toHaveFocus()
      expect(current).toHaveAccessibleDescription("That isn’t your current password.")
    })
  })

  describe("signed-in devices", () => {
    it("lists devices, marks this one and signs out another", async () => {
      renderPage()
      const list = await screen.findByRole("list", { name: "Signed-in devices" })
      const rows = within(list).getAllByRole("listitem")
      expect(rows[0]).toHaveTextContent("Chrome on macOS")
      expect(rows[0]).toHaveTextContent("This device")
      expect(within(rows[0]!).queryByRole("button")).toBeNull()
      expect(rows[1]).toHaveTextContent("Safari on iPhone")

      await userEvent.click(within(rows[1]!).getByRole("button", { name: /^Sign out Safari/ }))
      expect(authClient.revokeSession).toHaveBeenCalledWith({ token: "phone" })
      expect(toast.success).toHaveBeenCalledWith("Device signed out")
    })

    it("signs out everywhere else at once", async () => {
      renderPage()
      await userEvent.click(await screen.findByRole("button", { name: "Sign out everywhere else" }))
      expect(authClient.revokeOtherSessions).toHaveBeenCalled()
    })
  })

  describe("deleting the account", () => {
    it("asks for the password, then deletes and leaves for sign-in", async () => {
      renderPage()
      await userEvent.click(screen.getByRole("button", { name: "Delete account…" }))
      const dialog = await screen.findByRole("alertdialog", { name: "Delete your account?" })
      const password = within(dialog).getByLabelText("Password")
      expect(password).toHaveFocus()

      await userEvent.click(within(dialog).getByRole("button", { name: "Delete account" }))
      expect(password).toHaveAccessibleDescription("Enter your password to confirm.")
      expect(authClient.deleteUser).not.toHaveBeenCalled()

      await userEvent.type(password, "correct-horse-1")
      await userEvent.click(within(dialog).getByRole("button", { name: "Delete account" }))
      expect(authClient.deleteUser).toHaveBeenCalledWith({ password: "correct-horse-1" })
      expect(await screen.findByText("Sign-in page")).toBeInTheDocument()
      expect(toast.success).toHaveBeenCalledWith("Your account and its GIFs were deleted.")
    })

    it("keeps the dialog open on a wrong password", async () => {
      authClient.deleteUser.mockResolvedValueOnce({
        data: null,
        error: { code: "INVALID_PASSWORD", message: "Invalid password" },
      })
      renderPage()
      await userEvent.click(screen.getByRole("button", { name: "Delete account…" }))
      const dialog = await screen.findByRole("alertdialog")
      await userEvent.type(within(dialog).getByLabelText("Password"), "not-it")
      await userEvent.click(within(dialog).getByRole("button", { name: "Delete account" }))

      expect(within(dialog).getByLabelText("Password")).toHaveAccessibleDescription(
        "That isn’t your password.",
      )
      expect(screen.queryByText("Sign-in page")).toBeNull()
    })
  })
})

function device(token: string, userAgent: string, updatedAt: string) {
  return {
    id: `id-${token}`,
    token,
    userAgent,
    ipAddress: "203.0.113.5",
    createdAt: updatedAt,
    updatedAt,
  }
}

function renderPage() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={["/settings"]}>
        <Routes>
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/sign-in" element={<p>Sign-in page</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
