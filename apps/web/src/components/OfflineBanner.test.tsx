import { act, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { OfflineBanner } from "./OfflineBanner"

describe("OfflineBanner", () => {
  afterEach(() => vi.restoreAllMocks())

  it("appears while the browser is offline and goes away when it is back", () => {
    const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true)
    render(<OfflineBanner />)
    expect(screen.getByRole("status")).toBeEmptyDOMElement()

    onLine.mockReturnValue(false)
    act(() => void window.dispatchEvent(new Event("offline")))
    expect(screen.getByRole("status")).toHaveTextContent("You’re offline.")

    onLine.mockReturnValue(true)
    act(() => void window.dispatchEvent(new Event("online")))
    expect(screen.getByRole("status")).toBeEmptyDOMElement()
  })
})
