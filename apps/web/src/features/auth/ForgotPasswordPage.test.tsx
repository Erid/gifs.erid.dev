import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { authClient } from "../../../test/auth-client-mock"
import { ForgotPasswordPage } from "./ForgotPasswordPage"

vi.mock("@/api/auth-client", () => import("../../../test/auth-client-mock"))

describe("ForgotPasswordPage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("rejects an invalid email without calling the API", async () => {
    renderPage()
    await userEvent.type(screen.getByLabelText("Email"), "not-an-email")
    await userEvent.click(screen.getByRole("button", { name: "Send reset link" }))

    const email = screen.getByLabelText("Email")
    expect(email).toHaveFocus()
    expect(email).toHaveAccessibleDescription("Enter a valid email address.")
    expect(authClient.requestPasswordReset).not.toHaveBeenCalled()
  })

  it("asks only for the email, and answers without saying whether it has an account", async () => {
    renderPage()
    await userEvent.type(screen.getByLabelText("Email"), " ada@example.com ")
    await userEvent.click(screen.getByRole("button", { name: "Send reset link" }))

    expect(authClient.requestPasswordReset).toHaveBeenCalledWith({ email: "ada@example.com" })
    expect(await screen.findByRole("heading", { name: "Check your inbox" })).toBeInTheDocument()
    expect(screen.getByText(/If an account uses that address/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Back to sign in" })).toHaveAttribute(
      "href",
      "/sign-in",
    )
  })

  it("explains a failure and keeps the form", async () => {
    authClient.requestPasswordReset.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    renderPage()
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com")
    await userEvent.click(screen.getByRole("button", { name: "Send reset link" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("Can’t reach Loopshelf")
    expect(screen.getByRole("button", { name: "Send reset link" })).toBeEnabled()
  })
})

function renderPage() {
  render(
    <MemoryRouter>
      <ForgotPasswordPage />
    </MemoryRouter>,
  )
}
