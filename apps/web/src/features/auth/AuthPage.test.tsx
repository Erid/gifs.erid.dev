import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter, Route, Routes } from "react-router"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { authClient } from "../../../test/auth-client-mock"
import { AuthPage } from "./AuthPage"

vi.mock("@/api/auth-client", () => import("../../../test/auth-client-mock"))

describe("AuthPage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("rejects an invalid email without calling the API", async () => {
    renderPage()
    await userEvent.type(screen.getByLabelText("Email"), "not-an-email")
    await userEvent.type(screen.getByLabelText("Password"), "whatever")
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }))

    const email = screen.getByLabelText("Email")
    expect(email).toHaveFocus()
    expect(email).toBeInvalid()
    expect(email).toHaveAccessibleDescription("Enter a valid email address.")
    expect(authClient.signIn.email).not.toHaveBeenCalled()
  })

  it("marks every invalid field and clears a field's error once it is edited", async () => {
    renderPage()
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }))
    const email = screen.getByLabelText("Email")
    const password = screen.getByLabelText("Password")
    expect(email).toHaveAccessibleDescription("Enter a valid email address.")
    expect(password).toHaveAccessibleDescription("Enter your password.")

    await userEvent.type(password, "x")
    expect(password).not.toHaveAccessibleDescription()
    expect(email).toBeInvalid()
  })

  it("requires 8 characters when creating an account", async () => {
    renderPage()
    await userEvent.click(screen.getByRole("button", { name: "Create an account" }))
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com")
    await userEvent.type(screen.getByLabelText("Username"), "Ada.L")
    await userEvent.type(screen.getByLabelText("Password"), "short")
    await userEvent.click(screen.getByRole("button", { name: "Create account" }))

    const password = screen.getByLabelText("Password")
    expect(password).toHaveFocus()
    expect(password).toHaveAccessibleDescription(
      "Use at least 8 characters for your password. 8 to 128 characters.",
    )
    expect(authClient.signUp.email).not.toHaveBeenCalled()
  })

  it("shows and hides the password", async () => {
    renderPage()
    const password = screen.getByLabelText("Password")
    expect(password).toHaveAttribute("type", "password")

    await userEvent.click(screen.getByRole("button", { name: "Show password" }))
    expect(password).toHaveAttribute("type", "text")

    await userEvent.click(screen.getByRole("button", { name: "Hide password" }))
    expect(password).toHaveAttribute("type", "password")
  })

  it("creates an account and returns to the library", async () => {
    authClient.signUp.email.mockResolvedValue({ data: {}, error: null })
    renderPage()
    await userEvent.click(screen.getByRole("button", { name: "Create an account" }))
    await userEvent.type(screen.getByLabelText("Email"), "  ada@example.com ")
    await userEvent.type(screen.getByLabelText("Username"), " Ada.L ")
    await userEvent.type(screen.getByLabelText("Password"), "correct-horse-1")
    await userEvent.click(screen.getByRole("button", { name: "Create account" }))

    expect(authClient.signUp.email).toHaveBeenCalledWith({
      email: "ada@example.com",
      password: "correct-horse-1",
      name: "",
      username: "Ada.L",
    })
    expect(await screen.findByText("Library")).toBeInTheDocument()
  })

  it.each([
    ["", "Choose a username."],
    ["ab", "Use at least 3 characters for your username."],
    ["a".repeat(31), "Use at most 30 characters for your username."],
    ["ada lovelace", "Use only letters, digits, _ and ."],
  ])("rejects the username %j without calling the API", async (username, message) => {
    renderPage()
    await userEvent.click(screen.getByRole("button", { name: "Create an account" }))
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com")
    if (username) await userEvent.type(screen.getByLabelText("Username"), username)
    await userEvent.type(screen.getByLabelText("Password"), "correct-horse-1")
    await userEvent.click(screen.getByRole("button", { name: "Create account" }))

    const field = screen.getByLabelText("Username")
    expect(field).toHaveFocus()
    expect(field).toHaveAccessibleDescription(
      `${message} 3 to 30 letters, digits, _ or . Shown instead of your email.`,
    )
    expect(authClient.signUp.email).not.toHaveBeenCalled()
  })

  it("says a username is taken as soon as the person leaves the field", async () => {
    authClient.isUsernameAvailable.mockResolvedValueOnce({
      data: { available: false },
      error: null,
    })
    renderPage()
    await userEvent.click(screen.getByRole("button", { name: "Create an account" }))
    await userEvent.type(screen.getByLabelText("Username"), "Ada.L")
    await userEvent.tab()

    expect(authClient.isUsernameAvailable).toHaveBeenCalledWith({ username: "Ada.L" })
    expect(await screen.findByText("That username is taken. Try another.")).toBeInTheDocument()
    expect(screen.getByLabelText("Username")).toBeInvalid()
  })

  it("moves a taken username reported at sign-up onto the field", async () => {
    authClient.signUp.email.mockResolvedValue({
      data: null,
      error: { code: "USERNAME_IS_ALREADY_TAKEN", message: "Username is already taken." },
    })
    renderPage()
    await userEvent.click(screen.getByRole("button", { name: "Create an account" }))
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com")
    await userEvent.type(screen.getByLabelText("Username"), "Ada.L")
    await userEvent.type(screen.getByLabelText("Password"), "correct-horse-1")
    await userEvent.click(screen.getByRole("button", { name: "Create account" }))

    const field = screen.getByLabelText("Username")
    expect(await screen.findByText("That username is taken. Try another.")).toBeInTheDocument()
    expect(field).toHaveFocus()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("shows the server's message when sign-in fails", async () => {
    authClient.signIn.email.mockResolvedValue({
      data: null,
      error: { message: "Invalid email or password" },
    })
    renderPage()
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com")
    await userEvent.type(screen.getByLabelText("Password"), "wrong-password")
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password")
  })

  it("explains when the API can't be reached, and lets the person try again", async () => {
    authClient.signIn.email.mockRejectedValue(new TypeError("Failed to fetch"))
    renderPage()
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com")
    await userEvent.type(screen.getByLabelText("Password"), "whatever-1")
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("Can’t reach Loopshelf")
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled()
  })
})

function renderPage() {
  render(
    <MemoryRouter initialEntries={["/sign-in"]}>
      <Routes>
        <Route path="/sign-in" element={<AuthPage />} />
        <Route path="/" element={<p>Library</p>} />
      </Routes>
    </MemoryRouter>,
  )
}
