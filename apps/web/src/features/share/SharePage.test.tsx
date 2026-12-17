import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { apiError, json, stubApi } from "../../../test/api-stub"
import { mockSession } from "../../../test/auth-client-mock"
import { AppRoutes } from "../../routes"
import type { SharedGif } from "./use-shared-gif"

vi.mock("../auth/auth-client", () => import("../../../test/auth-client-mock"))

const token = "A".repeat(43)
const sharedGif: SharedGif = {
  name: "party",
  tags: ["fun", "loop"],
  width: 480,
  height: 270,
  imageUrl: `http://api.test/s/${token}/image.gif`,
  downloadUrl: `http://api.test/s/${token}/image.gif?download`,
}

describe("SharePage", () => {
  beforeEach(() => {
    // Signed out: the link must work for anyone.
    mockSession.current = { data: null, isPending: false }
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("shows the GIF, its name and tags, with links to open and download it", async () => {
    const calls = stubApi(() => json(sharedGif))
    renderAt(`/s/${token}`)

    expect(await screen.findByRole("heading", { level: 1, name: "party" })).toBeInTheDocument()
    expect(calls).toEqual([expect.objectContaining({ method: "GET", path: `/shares/${token}` })])

    const image = screen.getByRole("img", { name: "party" })
    expect(image).toHaveAttribute("src", sharedGif.imageUrl)
    expect(image).toHaveAttribute("width", "480")
    const tags = screen.getByRole("list", { name: "Tags" })
    expect(
      within(tags)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["fun", "loop"])
    expect(screen.getByRole("link", { name: "Open image" })).toHaveAttribute(
      "href",
      sharedGif.imageUrl,
    )
    expect(screen.getByRole("link", { name: "Download" })).toHaveAttribute(
      "href",
      sharedGif.downloadUrl,
    )
    expect(screen.getByRole("link", { name: "GIF Share" })).toHaveAttribute("href", "/")
  })

  it("leaves the tag list out when there are none", async () => {
    stubApi(() => json({ ...sharedGif, tags: [] }))
    renderAt(`/s/${token}`)

    await screen.findByRole("heading", { level: 1, name: "party" })
    expect(screen.queryByRole("list", { name: "Tags" })).not.toBeInTheDocument()
  })

  it("says so when the link no longer works", async () => {
    stubApi(() => apiError(404, "NOT_FOUND", "This link doesn't work anymore."))
    renderAt(`/s/${token}`)

    expect(
      await screen.findByRole("heading", { level: 1, name: "This link doesn’t work anymore" }),
    ).toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("explains other failures and tries again on request", async () => {
    let attempts = 0
    stubApi(() => {
      attempts += 1
      if (attempts > 1) return json(sharedGif)
      return new Response(JSON.stringify({ error: { code: "RATE_LIMITED", message: "Slow." } }), {
        status: 429,
        headers: { "content-type": "application/json", "retry-after": "60" },
      })
    })
    renderAt(`/s/${token}`)

    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent("This GIF couldn’t be loaded.")
    expect(alert).toHaveTextContent(/Try again in/)

    await userEvent.click(within(alert).getByRole("button", { name: "Try again" }))
    expect(await screen.findByRole("heading", { level: 1, name: "party" })).toBeInTheDocument()
  })
})

function renderAt(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
