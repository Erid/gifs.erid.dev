import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { GifGrid } from "./GifGrid"

const gif = {
  id: "7f1c0c3e-0000-4000-8000-000000000001",
  name: "party.gif",
  tags: [],
  sizeBytes: 2_500_000,
  createdAt: "2026-12-15T12:00:00.000Z",
}

describe("GifGrid", () => {
  it("shows a loading state", () => {
    render(<GifGrid gifs={undefined} isPending error={null} onRetry={vi.fn()} />)
    expect(screen.getByRole("list", { name: "Loading your GIFs" })).toHaveAttribute(
      "aria-busy",
      "true",
    )
  })

  it("shows the empty library", () => {
    render(<GifGrid gifs={[]} isPending={false} error={null} onRetry={vi.fn()} />)
    expect(screen.getByRole("heading", { name: "No GIFs yet" })).toBeInTheDocument()
  })

  it("shows a failure with a retry button", async () => {
    const onRetry = vi.fn()
    render(
      <GifGrid gifs={undefined} isPending={false} error={new Error("Offline")} onRetry={onRetry} />,
    )
    expect(screen.getByRole("alert")).toHaveTextContent("Offline")
    await userEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(onRetry).toHaveBeenCalled()
  })

  it("lists GIFs with their private image URL, name and size", () => {
    render(<GifGrid gifs={[gif]} isPending={false} error={null} onRetry={vi.fn()} />)
    const image = screen.getByRole("img", { name: "party.gif" })
    expect(image).toHaveAttribute("src", `http://api.test/gifs/${gif.id}/content`)
    expect(screen.getByText("2.5 MB")).toBeInTheDocument()
  })
})
