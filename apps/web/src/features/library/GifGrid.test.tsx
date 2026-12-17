import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ComponentProps } from "react"
import { MemoryRouter, type InitialEntry } from "react-router"
import { afterEach, describe, expect, it, vi } from "vitest"
import { gifItem } from "../../../test/fixtures"
import { aspectRatio } from "./GifCard"
import { GifGrid } from "./GifGrid"

const gif = gifItem({ tags: ["fun", "cats"], sizeBytes: 2_500_000 })

describe("GifGrid", () => {
  it("shows a loading state", () => {
    renderGrid({ gifs: undefined, isPending: true })
    expect(screen.getByRole("list", { name: "Loading your GIFs" })).toHaveAttribute(
      "aria-busy",
      "true",
    )
  })

  it("shows the empty library with a way to choose files", async () => {
    const onUpload = vi.fn()
    renderGrid({ gifs: [], onUpload })
    expect(screen.getByRole("heading", { name: "No GIFs yet" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Choose GIFs" }))
    expect(onUpload).toHaveBeenCalled()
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
    renderGrid({ gifs: undefined, error: new TypeError("Failed to fetch"), onRetry })
    expect(screen.getByRole("alert")).toHaveTextContent("Can’t reach GIF Share")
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
    expect(link).not.toHaveTextContent("Shared")
  })

  it("marks shared GIFs", () => {
    renderGrid({ gifs: [gifItem({ isShared: true })] })
    expect(screen.getByRole("link", { name: /party\.gif/ })).toHaveTextContent("Shared")
  })

  it("copies a GIF's link from the card", async () => {
    const onCopyLink = vi.fn()
    renderGrid({ gifs: [gif], onCopyLink })
    await userEvent.click(screen.getByRole("button", { name: "Copy link to party.gif" }))
    expect(onCopyLink).toHaveBeenCalledWith(gif)
  })

  it("offers edit and delete in the card's menu", async () => {
    const onDelete = vi.fn()
    renderGrid({ gifs: [gif], onDelete }, "/?q=par")
    await userEvent.click(screen.getByRole("button", { name: "More actions for party.gif" }))
    const menu = await screen.findByRole("menu")
    expect(within(menu).getByRole("menuitem", { name: "Edit" })).toHaveAttribute(
      "href",
      `/gifs/${gif.id}?q=par`,
    )
    await userEvent.click(within(menu).getByRole("menuitem", { name: "Delete" }))
    expect(onDelete).toHaveBeenCalledWith(gif)
  })

  it("gives focus back to the card whose editor just closed", () => {
    renderGrid({ gifs: [gif] }, { pathname: "/", state: { focusGifId: gif.id } })
    expect(screen.getByRole("link", { name: /party\.gif/ })).toHaveFocus()
  })

  it("marks the list busy while a new search loads", () => {
    renderGrid({ gifs: [gif], isUpdating: true })
    expect(screen.getByRole("list", { name: "Your GIFs" })).toHaveAttribute("aria-busy", "true")
  })
})

describe("GifGrid loading more", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("loads the next page when the end comes near, once per page", () => {
    const observers = stubIntersectionObserver()
    const onLoadMore = vi.fn()
    const { rerender } = renderGrid({ gifs: [gif], hasMore: true, onLoadMore })

    act(() => observers.at(-1)!.reach())
    expect(onLoadMore).toHaveBeenCalledTimes(1)

    // While the page loads nothing is watched; once it arrives, watching starts again.
    rerender(grid({ gifs: [gif], hasMore: true, isLoadingMore: true, onLoadMore }))
    expect(observers.at(-1)!.disconnected).toBe(true)
    rerender(grid({ gifs: [gif], hasMore: true, onLoadMore }))
    act(() => observers.at(-1)!.reach())
    expect(onLoadMore).toHaveBeenCalledTimes(2)
  })

  it("offers a button, and ignores presses while a page loads", async () => {
    const onLoadMore = vi.fn()
    const { rerender } = renderGrid({ gifs: [gif], hasMore: true, onLoadMore })
    await userEvent.click(screen.getByRole("button", { name: "Load more GIFs" }))
    expect(onLoadMore).toHaveBeenCalledTimes(1)

    rerender(grid({ gifs: [gif], hasMore: true, isLoadingMore: true, onLoadMore }))
    await userEvent.click(screen.getByRole("button", { name: "Loading more GIFs…" }))
    expect(onLoadMore).toHaveBeenCalledTimes(1)
    expect(screen.getByRole("list", { name: "Your GIFs" })).toHaveAttribute("aria-busy", "true")
  })

  it("keeps the GIFs shown when the next page fails, and tries again on request", async () => {
    const onLoadMore = vi.fn()
    renderGrid({
      gifs: [gif],
      hasMore: true,
      loadMoreError: new TypeError("Failed to fetch"),
      onLoadMore,
    })
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn’t load more GIFs.")
    expect(screen.getByRole("list", { name: "Your GIFs" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(onLoadMore).toHaveBeenCalled()
  })

  it("offers nothing on the last page or while a new search loads", () => {
    const { rerender } = renderGrid({ gifs: [gif], hasMore: false })
    expect(screen.queryByRole("button", { name: /load more/i })).not.toBeInTheDocument()
    rerender(grid({ gifs: [gif], hasMore: true, isUpdating: true, search: "cat" }))
    expect(screen.queryByRole("button", { name: /load more/i })).not.toBeInTheDocument()
  })
})

describe("aspectRatio", () => {
  it("keeps a GIF's proportions within limits, and squares unknown sizes", () => {
    expect(aspectRatio({ width: 480, height: 270 })).toBeCloseTo(16 / 9)
    expect(aspectRatio({ width: 3000, height: 100 })).toBe(2.5)
    expect(aspectRatio({ width: 100, height: 3000 })).toBe(0.5)
    expect(aspectRatio({ width: null, height: null })).toBe(1)
  })
})

function renderGrid(props: Partial<ComponentProps<typeof GifGrid>>, entry: InitialEntry = "/") {
  return render(grid(props, entry))
}

function grid(props: Partial<ComponentProps<typeof GifGrid>>, entry: InitialEntry = "/") {
  return (
    <MemoryRouter initialEntries={[entry]}>
      <GifGrid
        gifs={[]}
        isPending={false}
        error={null}
        onRetry={vi.fn()}
        search=""
        isUpdating={false}
        onClearSearch={vi.fn()}
        onUpload={vi.fn()}
        onCopyLink={vi.fn()}
        hasMore={false}
        isLoadingMore={false}
        loadMoreError={null}
        onLoadMore={vi.fn()}
        onDelete={vi.fn()}
        {...props}
      />
    </MemoryRouter>
  )
}

/** Replaces `IntersectionObserver` with fakes a test can move into view. */
function stubIntersectionObserver() {
  const observers: { reach: () => void; disconnected: boolean }[] = []
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: IntersectionObserverCallback) {
        const observer = {
          disconnected: false,
          reach: () =>
            callback(
              [{ isIntersecting: true } as IntersectionObserverEntry],
              {} as IntersectionObserver,
            ),
        }
        observers.push(observer)
        this.disconnect = () => void (observer.disconnected = true)
      }
      observe() {}
      disconnect: () => void
    },
  )
  return observers
}
