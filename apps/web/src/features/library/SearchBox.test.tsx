import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter, useLocation, useNavigate } from "react-router"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { SEARCH_DELAY_MS, SearchBox } from "./SearchBox"

describe("SearchBox", () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }))
  afterEach(() => vi.useRealTimers())

  it("writes the trimmed search to ?q= once typing pauses", async () => {
    renderAt("/")
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await user.type(screen.getByRole("searchbox"), " cat ")
    expect(location()).toBe("")

    act(() => vi.advanceTimersByTime(SEARCH_DELAY_MS))
    expect(location()).toBe("?q=cat")
    expect(screen.getByRole("searchbox")).toHaveValue(" cat ")
  })

  it("starts from ?q= and removes it when cleared", async () => {
    renderAt("/?q=dog")
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const field = screen.getByRole("searchbox")
    expect(field).toHaveValue("dog")

    await user.clear(field)
    act(() => vi.advanceTimersByTime(SEARCH_DELAY_MS))
    expect(location()).toBe("")
  })

  it("follows the URL when the search is cleared elsewhere", async () => {
    renderAt("/?q=dog")
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await user.click(screen.getByRole("button", { name: "Clear elsewhere" }))
    expect(screen.getByRole("searchbox")).toHaveValue("")
    act(() => vi.advanceTimersByTime(SEARCH_DELAY_MS))
    expect(location()).toBe("")
  })
})

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <SearchBox />
      <Probe />
    </MemoryRouter>,
  )
}

/** Shows the current query string and offers a way to change it from outside the box. */
function Probe() {
  const { search } = useLocation()
  const navigate = useNavigate()
  return (
    <>
      <output data-testid="location">{search}</output>
      <button type="button" onClick={() => navigate("/")}>
        Clear elsewhere
      </button>
    </>
  )
}

function location() {
  return screen.getByTestId("location").textContent
}
