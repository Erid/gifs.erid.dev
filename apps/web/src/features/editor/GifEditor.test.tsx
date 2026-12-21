import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Outlet, Route, Routes, useLocation } from "react-router"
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

  it("explains an unknown GIF", async () => {
    stubApi(() => apiError(404, "NOT_FOUND", "No such GIF in your library."))
    renderEditor(`/gifs/${gif.id}`)
    expect(await screen.findByText("This GIF doesn't exist.")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Back to your library" })).toHaveAttribute("href", "/")
  })
})

/** Canned API: the GIF exists, sharing returns a fixed URL, deleting succeeds. */
function respond(overrides: { patch?: () => Response; item?: GifItem }) {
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
  return render(
    <QueryClientProvider client={queryClient}>
      <TestRouter initialEntries={[url]}>
        <Routes>
          <Route path="/" element={<LibraryStandIn />}>
            <Route path="gifs/:id" element={<GifEditor />} />
          </Route>
        </Routes>
      </TestRouter>
    </QueryClientProvider>,
  )
}

const library = { neighbourOf: vi.fn(() => "next-gif"), deleteGif: vi.fn() }

function LibraryStandIn() {
  const { pathname, search, state } = useLocation()
  return (
    <>
      <output data-testid="location">{pathname + search}</output>
      <output data-testid="return-focus">{JSON.stringify(state)}</output>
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
