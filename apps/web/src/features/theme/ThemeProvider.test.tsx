import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { THEME_STORAGE_KEY, ThemeProvider, useTheme } from "./ThemeProvider"

describe("ThemeProvider", () => {
  let system: ReturnType<typeof stubSystemTheme>

  beforeEach(() => {
    localStorage.clear()
    document.documentElement.classList.remove("dark")
    system = stubSystemTheme(false)
  })

  afterEach(() => vi.unstubAllGlobals())

  it("follows the system theme by default, including later changes", () => {
    render(<ThemeProbe />, { wrapper: ThemeProvider })
    expect(screen.getByTestId("theme")).toHaveTextContent("system/light")
    expect(document.documentElement).not.toHaveClass("dark")

    act(() => system.setDark(true))

    expect(screen.getByTestId("theme")).toHaveTextContent("system/dark")
    expect(document.documentElement).toHaveClass("dark")
  })

  it("saves an explicit choice and restores it on the next visit", async () => {
    const { unmount } = render(<ThemeProbe />, { wrapper: ThemeProvider })
    await userEvent.click(screen.getByRole("button", { name: "Dark" }))

    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark")
    expect(document.documentElement).toHaveClass("dark")

    unmount()
    render(<ThemeProbe />, { wrapper: ThemeProvider })
    expect(screen.getByTestId("theme")).toHaveTextContent("dark/dark")
  })

  it("ignores an unknown saved value", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "sepia")
    render(<ThemeProbe />, { wrapper: ThemeProvider })
    expect(screen.getByTestId("theme")).toHaveTextContent("system/light")
  })
})

function ThemeProbe() {
  const { theme, resolvedTheme, setTheme } = useTheme()
  return (
    <>
      <p data-testid="theme">{`${theme}/${resolvedTheme}`}</p>
      <button type="button" onClick={() => setTheme("dark")}>
        Dark
      </button>
    </>
  )
}

/** jsdom has no matchMedia. This stand-in reports the system theme and can change it. */
function stubSystemTheme(initiallyDark: boolean) {
  let dark = initiallyDark
  const listeners = new Set<() => void>()
  vi.stubGlobal("matchMedia", () => ({
    get matches() {
      return dark
    },
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  }))
  return {
    setDark(next: boolean) {
      dark = next
      listeners.forEach((listener) => listener())
    },
  }
}
