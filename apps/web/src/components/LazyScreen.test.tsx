import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { lazy, startTransition, useState, type ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LazyScreen } from "./LazyScreen"

describe("LazyScreen", () => {
  // React reports every caught error to the console.
  beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}))
  afterEach(() => vi.restoreAllMocks())

  it("says it is loading until the screen arrives", async () => {
    const { Screen, arrive } = pendingScreen()
    render(
      <LazyScreen>
        <Screen />
      </LazyScreen>,
    )
    expect(screen.getByText("Loading…")).toBeInTheDocument()

    arrive()
    expect(await screen.findByText("Arrived")).toBeInTheDocument()
    expect(screen.queryByText("Loading…")).not.toBeInTheDocument()
  })

  it("offers a reload when the screen can't be loaded", async () => {
    const Missing = missingScreen()
    render(
      <LazyScreen>
        <Missing />
      </LazyScreen>,
    )
    expect(await screen.findByRole("alert")).toHaveTextContent("This page couldn’t be loaded.")
    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument()
  })

  it("offers a reload when the screen crashes", () => {
    render(
      <LazyScreen>
        <Crashing />
      </LazyScreen>,
    )
    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument()
  })

  it("shows loading at once when moving to a slow screen, as the router does", async () => {
    const { Screen } = pendingScreen()
    render(<TwoScreens first={<p>First</p>} second={<Screen />} />)

    await userEvent.click(screen.getByRole("button", { name: "Next" }))
    expect(screen.getByText("Loading…")).toBeInTheDocument()
    expect(screen.queryByText("First")).not.toBeInTheDocument()
  })

  it("forgets a failure when moving to another screen", async () => {
    const Missing = missingScreen()
    render(<TwoScreens first={<Missing />} second={<p>Second</p>} />)
    await screen.findByRole("alert")

    await userEvent.click(screen.getByRole("button", { name: "Next" }))
    expect(screen.getByText("Second")).toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })
})

/** Moves between two screens in a transition, like React Router's links. */
function TwoScreens({ first, second }: { first: ReactNode; second: ReactNode }) {
  const [moved, setMoved] = useState(false)
  return (
    <>
      <button onClick={() => startTransition(() => setMoved(true))}>Next</button>
      {moved ? (
        <LazyScreen key="second">{second}</LazyScreen>
      ) : (
        <LazyScreen key="first">{first}</LazyScreen>
      )}
    </>
  )
}

/** A screen that stays pending until `arrive` is called. */
function pendingScreen() {
  let arrive = () => {}
  const code = new Promise<{ default: () => ReactNode }>((resolve) => {
    arrive = () => resolve({ default: () => <p>Arrived</p> })
  })
  return { Screen: lazy(() => code), arrive }
}

function missingScreen() {
  return lazy(() =>
    Promise.reject(new TypeError("Failed to fetch dynamically imported module: /assets/x.js")),
  )
}

function Crashing(): never {
  throw new Error("A bug in the screen")
}
