import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { authClient } from "../../../test/auth-client-mock"
import { RESEND_COOLDOWN_MS, VerifyEmailBanner } from "./VerifyEmailBanner"

vi.mock("@/api/auth-client", () => import("../../../test/auth-client-mock"))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

describe("VerifyEmailBanner", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("asks for confirmation without showing the address", () => {
    render(<VerifyEmailBanner email="ada@example.com" />)
    const banner = screen.getByRole("complementary", { name: "Email confirmation" })
    expect(banner).toHaveTextContent("Confirm your email")
    expect(banner).not.toHaveTextContent("ada@example.com")
  })

  it("resends the link, then rests for a minute", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    render(<VerifyEmailBanner email="ada@example.com" />)
    await userEvent.click(screen.getByRole("button", { name: "Resend email" }))

    expect(authClient.sendVerificationEmail).toHaveBeenCalledWith({ email: "ada@example.com" })
    expect(toast.success).toHaveBeenCalledWith("Sent. Check your inbox for the link.")
    expect(screen.getByRole("button", { name: "Email sent" })).toBeDisabled()

    await act(() => vi.advanceTimersByTimeAsync(RESEND_COOLDOWN_MS))
    expect(screen.getByRole("button", { name: "Resend email" })).toBeEnabled()
  })

  it("explains a failure and lets the person try again", async () => {
    authClient.sendVerificationEmail.mockResolvedValueOnce({
      data: null,
      error: { status: 429, message: "Too many requests. Please try again later." },
    })
    render(<VerifyEmailBanner email="ada@example.com" />)
    await userEvent.click(screen.getByRole("button", { name: "Resend email" }))

    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/^Couldn’t send the email: /))
    expect(screen.getByRole("button", { name: "Resend email" })).toBeEnabled()
  })
})
