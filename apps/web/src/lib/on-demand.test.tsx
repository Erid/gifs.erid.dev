import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Suspense, useState, type ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"
import { onDemand } from "./on-demand"

describe("onDemand", () => {
  it("fetches the code when the screen is first shown", async () => {
    const load = vi.fn(async () => ({ Counter }))
    const Screen = onDemand(load).screen((module) => module.Counter)
    expect(load).not.toHaveBeenCalled()

    renderScreen(Screen)
    expect(screen.getByText("Loading…")).toBeInTheDocument()
    expect(await screen.findByRole("button", { name: "Count 0" })).toBeInTheDocument()
  })

  it("shows a preloaded screen at once, without a loading page", async () => {
    const counter = onDemand(async () => ({ Counter }))
    const Screen = counter.screen((module) => module.Counter)
    await act(async () => counter.preload())

    renderScreen(Screen)
    expect(screen.getByRole("button", { name: "Count 0" })).toBeInTheDocument()
  })

  it("asks again when the preload failed", async () => {
    const load = vi.fn(async () => ({ Counter }))
    load.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    const counter = onDemand(load)
    const Screen = counter.screen((module) => module.Counter)
    await act(async () => counter.preload())

    renderScreen(Screen)
    expect(await screen.findByRole("button", { name: "Count 0" })).toBeInTheDocument()
    expect(load).toHaveBeenCalledTimes(2)
  })

  it("keeps the screen's state when it renders again after loading", async () => {
    const Screen = onDemand(async () => ({ Counter })).screen((module) => module.Counter)
    const { rerender } = renderScreen(Screen)
    await userEvent.click(await screen.findByRole("button", { name: "Count 0" }))

    rerender(inSuspense(Screen))
    expect(screen.getByRole("button", { name: "Count 1" })).toBeInTheDocument()
  })
})

function Counter() {
  const [count, setCount] = useState(0)
  return <button onClick={() => setCount(count + 1)}>Count {count}</button>
}

function renderScreen(Screen: () => ReactNode) {
  return render(inSuspense(Screen))
}

function inSuspense(Screen: () => ReactNode) {
  return (
    <Suspense fallback="Loading…">
      <Screen />
    </Suspense>
  )
}
