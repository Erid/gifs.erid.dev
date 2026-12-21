import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Outlet, Route, Routes, useLocation, useNavigate } from "react-router"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { apiError, json, stubApi, type ApiCall } from "../../../test/api-stub"
import { mockSession } from "../../../test/auth-client-mock"
import { cachedList, gifItem } from "../../../test/fixtures"
import { TestRouter } from "../../../test/TestRouter"
import type { GifItem } from "@/api/gif-queries"
import { queryKeys } from "@/api/query-keys"
import type { LibraryOutlet } from "@/features/library/library-outlet"
import { GifEditor } from "./GifEditor"

vi.mock("@/api/auth-client", () => import("../../../test/auth-client-mock"))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

const gif: GifItem = gifItem({ tags: ["fun"] })
const shareUrl = "http://api.test/s/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"

describe("GifEditor", () => {
  beforeEach(() => {
    mockSession.current = {
      data: { user: { id: "user-1", email: "a@example.com" } },
      isPending: false,
    }
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it("saves only the changed fields and returns to the same search", async () => {
    const calls = stubApi(respond({ patch: () => json({ ...gif, name: "renamed.gif" }) }))
    renderEditor(`/gifs/${gif.id}?q=par`)
    const user = userEvent.setup()

    const name = await screen.findByLabelText("Name")
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
    await user.clear(name)
    await user.type(name, " renamed.gif ")
    await user.click(screen.getByRole("button", { name: "Save" }))

    await waitFor(() => expect(location()).toBe("/?q=par"))
    expect(patches(calls)).toEqual([{ name: "renamed.gif" }])
    expect(toast.success).toHaveBeenCalledWith("Saved", { description: "renamed.gif" })
  })

  it("keeps the edits and shows why when saving fails", async () => {
    stubApi(respond({ patch: () => apiError(400, "INVALID_REQUEST", "tags.0: Too long.") }))
    renderEditor(`/gifs/${gif.id}`)
    const user = userEvent.setup()

    await user.type(await screen.findByRole("textbox", { name: "Tags" }), "cats{Enter}")
    await user.click(screen.getByRole("button", { name: "Save" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't save: tags.0: Too long.")
    expect(screen.getByRole("button", { name: "Remove tag cats" })).toBeInTheDocument()
    expect(location()).toBe(`/gifs/${gif.id}`)
  })

  it("blocks saving a blank name", async () => {
    stubApi(respond({}))
    renderEditor(`/gifs/${gif.id}`)
    const user = userEvent.setup()
    await user.clear(await screen.findByLabelText("Name"))
    expect(screen.getByText("Enter a name.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
  })

  it("creates a link and copies it", async () => {
    const calls = stubApi(respond({}))
    renderEditor(`/gifs/${gif.id}`)
    const user = userEvent.setup()
    const writeText = vi.spyOn(navigator.clipboard, "writeText")

    await user.click(await screen.findByRole("button", { name: "Create link" }))

    expect(await screen.findByText("Link copied.")).toBeInTheDocument()
    expect(writeText).toHaveBeenCalledWith(shareUrl)
    expect(calls.some((call) => call.method === "POST" && call.path.endsWith("/share-link"))).toBe(
      true,
    )
  })

  it("shows the link in a field when the clipboard is refused", async () => {
    stubApi(respond({}))
    renderEditor(`/gifs/${gif.id}`)
    const user = userEvent.setup()
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"))

    await user.click(await screen.findByRole("button", { name: "Create link" }))
    expect(await screen.findByRole("textbox", { name: "Public link" })).toHaveValue(shareUrl)
  })

  it("stops sharing and confirms the old link no longer works", async () => {
    const calls = stubApi(respond({ item: { ...gif, isShared: true } }))
    renderEditor(`/gifs/${gif.id}`)

    await userEvent.click(await screen.findByRole("button", { name: "Stop sharing" }))

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Sharing stopped", {
        description: "The old link no longer works.",
      }),
    )
    expect(
      calls.some((call) => call.method === "DELETE" && call.path.endsWith("/share-link")),
    ).toBe(true)
  })

  it("hands the GIF to the library to delete, then returns focus to the next card", async () => {
    const calls = stubApi(respond({}))
    renderEditor(`/gifs/${gif.id}`)

    await userEvent.click(await screen.findByRole("button", { name: "Delete" }))

    // The library hides it and sends the request after its undo window.
    expect(library.deleteGif).toHaveBeenCalledWith(gif)
    expect(calls.some((call) => call.method === "DELETE")).toBe(false)
    await waitFor(() => expect(location()).toBe("/"))
    expect(returnFocus()).toEqual({ focusGifId: "next-gif" })
  })

  it("shows the GIF from the library's list at once, while it reloads", () => {
    stubApi(() => new Promise<Response>(() => {})) // never answers
    renderEditor(`/gifs/${gif.id}`, (client) =>
      client.setQueryData(queryKeys.gifList("user-1", ""), cachedList([], [gif])),
    )
    expect(screen.getByLabelText("Name")).toHaveValue("party.gif")
  })

  describe("with unsaved edits", () => {
    const waysOut: [string, (user: User) => Promise<void>][] = [
      ["Escape", (user) => user.keyboard("{Escape}")],
      ["the close button", (user) => user.click(screen.getByRole("button", { name: "Close" }))],
      ["an outside click", (user) => user.click(backdrop())],
      ["Cancel", (user) => user.click(screen.getByRole("button", { name: "Cancel" }))],
      ["browser Back", () => goBack()],
    ]

    it.each(waysOut)("asks before %s closes the editor", async (_name, leave) => {
      const calls = stubApi(respond({}))
      renderEditor(`/gifs/${gif.id}?q=par`)
      const user = userEvent.setup()
      await user.type(await screen.findByLabelText("Name"), "!")

      await leave(user)
      await user.click(within(await prompt()).getByRole("button", { name: "Keep editing" }))
      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument())
      expect(screen.getByLabelText("Name")).toHaveValue("party.gif!")
      expect(location()).toBe(`/gifs/${gif.id}?q=par`)

      await leave(user)
      await user.click(within(await prompt()).getByRole("button", { name: "Discard" }))
      await waitFor(() => expect(location()).toBe("/?q=par"))
      expect(patches(calls)).toEqual([])
      expect(toast.success).not.toHaveBeenCalled()
    })

    it.each(waysOut)("closes at once with %s when nothing has changed", async (_name, leave) => {
      const calls = stubApi(respond({}))
      renderEditor(`/gifs/${gif.id}?q=par`)
      const user = userEvent.setup()
      // Edited and put back, which counts as unchanged.
      await user.type(await screen.findByLabelText("Name"), "!{Backspace}")
      await user.type(screen.getByRole("textbox", { name: "Tags" }), "x{Backspace}")

      await leave(user)
      await waitFor(() => expect(location()).toBe("/?q=par"))
      expect(patches(calls)).toEqual([])
    })

    it("saves from the prompt, then returns focus to the GIF", async () => {
      const calls = stubApi(respond({ patch: () => json({ ...gif, name: "party.gif!" }) }))
      renderEditor(`/gifs/${gif.id}?q=par`)
      const user = userEvent.setup()
      await user.type(await screen.findByLabelText("Name"), "!{Escape}")
      await user.click(within(await prompt()).getByRole("button", { name: "Save" }))

      await waitFor(() => expect(location()).toBe("/?q=par"))
      expect(returnFocus()).toEqual({ focusGifId: gif.id })
      expect(patches(calls)).toEqual([{ name: "party.gif!" }])
    })

    it("asks about removed tags", async () => {
      stubApi(respond({}))
      renderEditor(`/gifs/${gif.id}`)
      const user = userEvent.setup()
      await user.click(await screen.findByRole("button", { name: "Remove tag fun" }))
      await user.keyboard("{Escape}")
      expect(await prompt()).toHaveAccessibleName("Save your changes?")
    })

    it("counts a half-typed tag as an edit and saves it", async () => {
      const calls = stubApi(respond({ patch: () => json({ ...gif, tags: ["fun", "cats"] }) }))
      renderEditor(`/gifs/${gif.id}`)
      const user = userEvent.setup()
      await user.type(await screen.findByRole("textbox", { name: "Tags" }), "cats{Escape}")
      await user.click(within(await prompt()).getByRole("button", { name: "Save" }))

      await waitFor(() => expect(location()).toBe("/"))
      expect(patches(calls)).toEqual([{ tags: ["fun", "cats"] }])
    })

    it.each([
      ["Name", "", "Enter a name."],
      ["Tags", "FUN", '"FUN" is already a tag.'],
    ])("offers no Save while %s is invalid, and says why", async (field, keys, reason) => {
      const calls = stubApi(respond({}))
      renderEditor(`/gifs/${gif.id}`)
      const user = userEvent.setup()
      const input = await screen.findByRole("textbox", { name: field })
      if (field === "Name") await user.clear(input)
      else await user.type(input, keys)
      expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()

      await user.keyboard("{Escape}")
      expect(await prompt()).toHaveAccessibleDescription(expect.stringContaining(reason))
      expect(within(await prompt()).queryByRole("button", { name: "Save" })).toBeNull()
      expect(patches(calls)).toEqual([])
    })

    it("stays open while saving, then keeps the draft on failure and saves on retry", async () => {
      const answers = [heldAnswer(), heldAnswer()]
      let attempt = 0
      const calls = stubApi(respond({ patch: () => answers[attempt++]!.promise }))
      renderEditor(`/gifs/${gif.id}`)
      const user = userEvent.setup()
      await user.type(await screen.findByRole("textbox", { name: "Tags" }), "cats{Escape}")
      await user.click(within(await prompt()).getByRole("button", { name: "Save" }))
      expect(await screen.findByRole("button", { name: "Saving…" })).toBeDisabled()

      await goBack()
      await user.keyboard("{Escape}")
      expect(location()).toBe(`/gifs/${gif.id}`)
      expect(unloadIsHeld()).toBe(true)
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()

      answers[0]!.resolve(apiError(503, "UNAVAILABLE", "Busy."))
      expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't save")
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
      expect(screen.getByRole("button", { name: "Remove tag cats" })).toBeInTheDocument()
      expect(toast.success).not.toHaveBeenCalled()

      await user.click(screen.getByRole("button", { name: "Save" }))
      answers[1]!.resolve(json({ ...gif, tags: ["fun", "cats"] }))
      await waitFor(() => expect(location()).toBe("/"))
      expect(patches(calls)).toEqual([{ tags: ["fun", "cats"] }, { tags: ["fun", "cats"] }])
    })

    it("deletes without asking", async () => {
      stubApi(respond({}))
      renderEditor(`/gifs/${gif.id}`)
      const user = userEvent.setup()
      await user.type(await screen.findByLabelText("Name"), "!")
      await user.click(screen.getByRole("button", { name: "Delete" }))
      await waitFor(() => expect(location()).toBe("/"))
      expect(library.deleteGif).toHaveBeenCalled()
    })

    it("has the browser warn about a reload only when there is something to lose", async () => {
      stubApi(respond({}))
      renderEditor(`/gifs/${gif.id}`)
      const name = await screen.findByLabelText("Name")
      expect(unloadIsHeld()).toBe(false)
      await userEvent.type(name, "!")
      expect(unloadIsHeld()).toBe(true)
      await userEvent.type(name, "{Backspace}")
      expect(unloadIsHeld()).toBe(false)
    })

    it("keeps them when refreshing the GIF fails", async () => {
      const answer = heldAnswer()
      stubApi(() => answer.promise)
      const client = renderEditor(`/gifs/${gif.id}`, (cache) =>
        cache.setQueryData(queryKeys.gifList("user-1", ""), cachedList([], [gif])),
      )
      await userEvent.type(screen.getByLabelText("Name"), "!")
      answer.resolve(apiError(503, "UNAVAILABLE", "Busy."))
      const key = queryKeys.gif("user-1", gif.id)
      await waitFor(() => expect(client.getQueryState(key)?.status).toBe("error"))
      expect(screen.getByLabelText("Name")).toHaveValue("party.gif!")
    })

    it("shows a refreshed name and tags where nothing was edited", async () => {
      stubApi(respond({}))
      const client = renderEditor(`/gifs/${gif.id}`)
      const user = userEvent.setup()
      await screen.findByLabelText("Name")
      act(() => {
        const renamed: GifItem = { ...gif, name: "elsewhere.gif", tags: ["new"] }
        client.setQueryData(queryKeys.gif("user-1", gif.id), renamed)
      })
      expect(await screen.findByDisplayValue("elsewhere.gif")).toBeInTheDocument()
      await user.keyboard("{Escape}")
      await waitFor(() => expect(location()).toBe("/"))
    })
  })

  it("explains a GIF deleted elsewhere, even if the library still lists it", async () => {
    stubApi(() => apiError(404, "NOT_FOUND", "No such GIF in your library."))
    renderEditor(`/gifs/${gif.id}`, (client) =>
      client.setQueryData(queryKeys.gifList("user-1", ""), cachedList([], [gif])),
    )
    expect(await screen.findByText("This GIF doesn't exist.")).toBeInTheDocument()
  })

  it("explains an unknown GIF", async () => {
    stubApi(() => apiError(404, "NOT_FOUND", "No such GIF in your library."))
    renderEditor(`/gifs/${gif.id}`)
    expect(await screen.findByText("This GIF doesn't exist.")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Back to your library" })).toHaveAttribute("href", "/")
  })
})

/** Canned API: the GIF exists, sharing returns a fixed URL, deleting succeeds. */
function respond(overrides: { patch?: () => Response | Promise<Response>; item?: GifItem }) {
  const item = overrides.item ?? gif
  return (call: ApiCall) => {
    if (call.method === "PATCH") return overrides.patch?.() ?? json(item)
    if (call.method === "POST") return json({ url: shareUrl })
    if (call.method === "DELETE") return new Response(null, { status: 204 })
    if (call.path.startsWith("/gifs/")) return json(item)
    return json({ items: [item], nextCursor: null })
  }
}

function patches(calls: ApiCall[]) {
  return calls.filter((call) => call.method === "PATCH").map((call) => call.body)
}

function renderEditor(url: string, seed?: (client: QueryClient) => void) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  seed?.(queryClient)
  // Opened from the library, so Back returns there with the same search.
  const libraryUrl = `/${new URL(url, "http://app.test").search}`
  render(
    <QueryClientProvider client={queryClient}>
      <TestRouter initialEntries={[libraryUrl, url]}>
        <Routes>
          <Route path="/" element={<LibraryStandIn />}>
            <Route path="gifs/:id" element={<GifEditor />} />
          </Route>
        </Routes>
      </TestRouter>
    </QueryClientProvider>,
  )
  return queryClient
}

type User = ReturnType<typeof userEvent.setup>

/** Stands in for the browser's Back button, out of reach of the modal dialog's focus trap. */
async function goBack() {
  await act(async () => fireEvent.click(screen.getByTestId("back")))
}

function backdrop() {
  return document.querySelector<HTMLElement>('[data-slot="dialog-overlay"]')!
}

/** A response that arrives when the test calls `resolve`. */
function heldAnswer() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((settle) => (resolve = settle))
  return { promise, resolve }
}

function prompt() {
  return screen.findByRole("alertdialog")
}

/** Whether the browser would show its "Leave site?" warning. */
function unloadIsHeld() {
  return !window.dispatchEvent(new Event("beforeunload", { cancelable: true }))
}

const library = { neighbourOf: vi.fn(() => "next-gif"), deleteGif: vi.fn() }

function LibraryStandIn() {
  const { pathname, search, state } = useLocation()
  const navigate = useNavigate()
  return (
    <>
      <output data-testid="location">{pathname + search}</output>
      <output data-testid="return-focus">{JSON.stringify(state)}</output>
      <button data-testid="back" onClick={() => void navigate(-1)} />
      <Outlet context={library satisfies LibraryOutlet} />
    </>
  )
}

function location() {
  return screen.getByTestId("location").textContent
}

function returnFocus(): unknown {
  return JSON.parse(screen.getByTestId("return-focus").textContent ?? "null")
}
