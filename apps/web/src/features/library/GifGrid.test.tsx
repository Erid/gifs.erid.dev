import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ComponentProps } from "react"
import { MemoryRouter } from "react-router"
import { describe, expect, it, vi } from "vitest"
import { GifGrid } from "./GifGrid"

const gif = {
  id: "7f1c0c3e-0000-4000-8000-000000000001",
  name: "party.gif",
  tags: ["fun", "cats"],
  sizeBytes: 2_500_000,
  createdAt: "2026-12-15T12:00:00.000Z",
  isShared: false,
}

describe("GifGrid", () => {
  it("shows a loading state", () => {
    renderGrid({ gifs: undefined, isPending: true })
    expect(screen.getByRole("list", { name: "Loading your GIFs" })).toHaveAttribute(
      "aria-busy",
      "true",
    )
  })

  it("shows the empty library", () => {
    renderGrid({ gifs: [] })
    expect(screen.getByRole("heading", { name: "No GIFs yet" })).toBeInTheDocument()
  })

  it("tells an empty search apart from an empty library, and clears it", async () => {
    const onClearSearch = vi.fn()
    renderGrid({ gifs: [], search: "zebra", onClearSearch })
    expect(screen.getByRole("heading", { name: "No GIFs match “zebra”" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Clear search" }))
    expect(onClearSearch).toHaveBeenCalled()
  })

  it("shows a failure with a retry button", async () => {
    const onRetry = vi.fn()
    renderGrid({ gifs: undefined, error: new Error("Offline"), onRetry })
    expect(screen.getByRole("alert")).toHaveTextContent("Offline")
    await userEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(onRetry).toHaveBeenCalled()
  })

  it("links each GIF to its editor, keeping the search", () => {
    renderGrid({ gifs: [gif] }, "/?q=par")
    const link = screen.getByRole("link", { name: /party\.gif/ })
    expect(link).toHaveAttribute("href", `/gifs/${gif.id}?q=par`)
    expect(link.querySelector("img")).toHaveAttribute(
      "src",
      `http://api.test/gifs/${gif.id}/content`,
    )
    expect(link).toHaveTextContent("2.5 MB")
    expect(link).toHaveTextContent("fun · cats")
  })

  it("gives focus back to the card whose editor just closed", () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: "/", state: { focusGifId: gif.id } }]}>
        <GifGrid
          gifs={[gif]}
          isPending={false}
          error={null}
          onRetry={vi.fn()}
          search=""
          isUpdating={false}
          onClearSearch={vi.fn()}
        />
      </MemoryRouter>,
    )
    expect(screen.getByRole("link", { name: /party\.gif/ })).toHaveFocus()
  })

  it("marks the list busy while a new search loads", () => {
    renderGrid({ gifs: [gif], isUpdating: true })
    expect(screen.getByRole("list", { name: "Your GIFs" })).toHaveAttribute("aria-busy", "true")
  })
})

function renderGrid(props: Partial<ComponentProps<typeof GifGrid>>, url = "/") {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <GifGrid
        gifs={[]}
        isPending={false}
        error={null}
        onRetry={vi.fn()}
        search=""
        isUpdating={false}
        onClearSearch={vi.fn()}
        {...props}
      />
    </MemoryRouter>,
  )
}
