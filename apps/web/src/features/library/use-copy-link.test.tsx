import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { apiError, json, stubApi } from "../../../test/api-stub"
import { gifItem } from "../../../test/fixtures"
import { useCopyLink } from "./use-copy-link"

vi.mock("../auth/auth-client", () => import("../../../test/auth-client-mock"))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

const gif = gifItem()
const url = "http://api.test/s/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"

describe("useCopyLink", () => {
  beforeEach(() => {
    userEvent.setup() // installs a clipboard stand-in
    vi.clearAllMocks()
  })
  afterEach(() => vi.unstubAllGlobals())

  it("creates the link, copies it and confirms", async () => {
    const calls = stubApi(() => json({ url }))
    await copy()
    expect(calls).toEqual([
      expect.objectContaining({ method: "POST", path: `/gifs/${gif.id}/share-link` }),
    ])
    expect(await navigator.clipboard.readText()).toBe(url)
    expect(toast.success).toHaveBeenCalledWith("Link copied", { description: "party.gif" })
  })

  it("shows the link when the clipboard is refused", async () => {
    stubApi(() => json({ url }))
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"))
    await copy()
    expect(toast.info).toHaveBeenCalledWith(
      "Copy this link",
      expect.objectContaining({ description: url }),
    )
  })

  it("reports a failure to create the link", async () => {
    stubApi(() => apiError(404, "NOT_FOUND", "No such GIF in your library."))
    await copy()
    expect(toast.error).toHaveBeenCalledWith("Couldn’t create a link", {
      description: "No such GIF in your library.",
    })
  })
})

async function copy() {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
  )
  const { result } = renderHook(() => useCopyLink("user-1"), { wrapper })
  await act(() => result.current(gif))
}
