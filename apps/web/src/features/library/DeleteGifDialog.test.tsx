import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState, type ComponentProps } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { apiError, stubApi } from "../../../test/api-stub"
import { gifItem } from "../../../test/fixtures"
import { DeleteGifDialog } from "./DeleteGifDialog"

vi.mock("../auth/auth-client", () => import("../../../test/auth-client-mock"))

const gif = gifItem({ isShared: true })

describe("DeleteGifDialog", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("asks first, with keeping the GIF as the focused choice", async () => {
    const calls = stubApi(() => new Response(null, { status: 204 }))
    const { onClose } = renderDialog()

    expect(screen.getByRole("alertdialog", { name: "Delete “party.gif”?" })).toHaveTextContent(
      "Its public link will stop working.",
    )
    await waitFor(() => expect(screen.getByRole("button", { name: "Keep it" })).toHaveFocus())
    await userEvent.click(screen.getByRole("button", { name: "Keep it" }))

    expect(onClose).toHaveBeenCalled()
    expect(calls).toHaveLength(0)
  })

  it("deletes after confirmation", async () => {
    const calls = stubApi(() => new Response(null, { status: 204 }))
    const { onClose, onDeleted } = renderDialog()

    await userEvent.click(screen.getByRole("button", { name: "Delete GIF" }))

    await waitFor(() => expect(onDeleted).toHaveBeenCalled())
    expect(onClose).toHaveBeenCalled()
    expect(calls).toEqual([expect.objectContaining({ method: "DELETE", path: `/gifs/${gif.id}` })])
  })

  it("moves focus to the chosen element after deleting, since its trigger is gone", async () => {
    stubApi(() => new Response(null, { status: 204 }))
    const next = document.createElement("button")
    document.body.append(next)
    renderDialog({ focusAfterDelete: () => next })

    await userEvent.click(screen.getByRole("button", { name: "Delete GIF" }))

    await waitFor(() => expect(next).toHaveFocus())
    next.remove()
  })

  it("stays open and explains a failure", async () => {
    stubApi(() => apiError(503, "STORAGE_UNAVAILABLE", "Storage is unavailable."))
    const { onClose } = renderDialog()

    await userEvent.click(screen.getByRole("button", { name: "Delete GIF" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("GIF Share is busy right now.")
    expect(onClose).not.toHaveBeenCalled()
  })
})

function renderDialog(props: Partial<ComponentProps<typeof DeleteGifDialog>> = {}) {
  const onClose = vi.fn()
  const onDeleted = vi.fn()
  // Closing is the parent's job: it clears `gif`. This wrapper does the same.
  function Parent() {
    const [current, setCurrent] = useState<typeof gif | null>(gif)
    return (
      <DeleteGifDialog
        userId="user-1"
        gif={current}
        onClose={() => {
          onClose()
          setCurrent(null)
        }}
        onDeleted={onDeleted}
        {...props}
      />
    )
  }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Parent />
    </QueryClientProvider>,
  )
  return { onClose, onDeleted }
}
