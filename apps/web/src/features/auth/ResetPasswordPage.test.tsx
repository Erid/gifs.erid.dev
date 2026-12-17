import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter, Route, Routes } from "react-router"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { authClient } from "../../../test/auth-client-mock"
import { ResetPasswordPage } from "./ResetPasswordPage"

vi.mock("@/api/auth-client", () => import("../../../test/auth-client-mock"))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

describe("ResetPasswordPage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("sets the new password with the link's token, then sends the person to sign in", async () => {
    renderPage("/reset-password?token=abc123")
    await userEvent.type(screen.getByLabelText("New password"), "new-horse-22")
    await userEvent.type(screen.getByLabelText("Confirm new password"), "new-horse-22")
    await userEvent.click(screen.getByRole("button", { name: "Set new password" }))

    expect(authClient.resetPassword).toHaveBeenCalledWith({
      newPassword: "new-horse-22",
      token: "abc123",
    })
    expect(await screen.findByText("Sign-in page")).toBeInTheDocument()
    expect(toast.success).toHaveBeenCalledWith("Password changed. Sign in with your new password.")
  })

  it("checks length and that both entries match before calling the API", async () => {
    renderPage("/reset-password?token=abc123")
    await userEvent.type(screen.getByLabelText("New password"), "short")
    await userEvent.click(screen.getByRole("button", { name: "Set new password" }))
    expect(screen.getByLabelText("New password")).toHaveFocus()
    expect(screen.getByLabelText("New password")).toHaveAccessibleDescription(
      "Use at least 8 characters for your password. 8 to 128 characters.",
    )

    await userEvent.type(screen.getByLabelText("New password"), "-and-longer")
    await userEvent.type(screen.getByLabelText("Confirm new password"), "something-else")
    await userEvent.click(screen.getByRole("button", { name: "Set new password" }))
    expect(screen.getByLabelText("Confirm new password")).toHaveFocus()
    expect(screen.getByLabelText("Confirm new password")).toHaveAccessibleDescription(
      "The two passwords don’t match. Type it again.",
    )
    expect(authClient.resetPassword).not.toHaveBeenCalled()
  })

  it("offers a new link when the token has expired or was used", async () => {
    authClient.resetPassword.mockResolvedValueOnce({
      data: null,
      error: { code: "INVALID_TOKEN", message: "Invalid token" },
    })
    renderPage("/reset-password?token=old")
    await userEvent.type(screen.getByLabelText("New password"), "new-horse-22")
    await userEvent.type(screen.getByLabelText("Confirm new password"), "new-horse-22")
    await userEvent.click(screen.getByRole("button", { name: "Set new password" }))

    expect(await screen.findByRole("heading", { name: "This link has expired" })).toBeVisible()
    expect(screen.getByRole("link", { name: "Send a new link" })).toHaveAttribute(
      "href",
      "/forgot-password",
    )
  })

  it("offers a new link straight away when the address has no token", () => {
    renderPage("/reset-password")
    expect(screen.getByRole("heading", { name: "This link has expired" })).toBeVisible()
  })

  it("explains other failures and keeps what was typed", async () => {
    authClient.resetPassword.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    renderPage("/reset-password?token=abc123")
    await userEvent.type(screen.getByLabelText("New password"), "new-horse-22")
    await userEvent.type(screen.getByLabelText("Confirm new password"), "new-horse-22")
    await userEvent.click(screen.getByRole("button", { name: "Set new password" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("Can’t reach GIF Share")
    expect(screen.getByLabelText("New password")).toHaveValue("new-horse-22")
  })
})

function renderPage(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/sign-in" element={<p>Sign-in page</p>} />
      </Routes>
    </MemoryRouter>,
  )
}
