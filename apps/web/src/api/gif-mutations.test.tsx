import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { apiError, json, stubApi } from "../../test/api-stub"
import { cachedItems, cachedList, gifItem } from "../../test/fixtures"
import { addUploadedGif, forgetDeletedGif, useShareLink, useUpdateGif } from "./gif-mutations"
import { useGifs, type CachedGifList, type GifItem } from "./gifs"
import { queryKeys } from "./query-keys"

vi.mock("../features/auth/auth-client", () => import("../../test/auth-client-mock"))

const gif: GifItem = gifItem({ name: "old.gif", tags: ["a"] })
const other: GifItem = { ...gif, id: "7f1c0c3e-0000-4000-8000-000000000002", name: "other.gif" }

describe("useUpdateGif", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("shows the change in every cached list and the detail before the server answers", async () => {
    let answer: (response: Response) => void = () => undefined
    const calls = stubApi(() => new Promise((resolve) => (answer = resolve)))
    const queryClient = seededClient()
    const { result } = renderHook(() => useUpdateGif("user-1"), {
      wrapper: withClient(queryClient),
    })

    act(() => result.current.mutate({ id: gif.id, changes: { name: "new.gif" } }))

    await waitFor(() => expect(cachedNames(queryClient)).toEqual(["new.gif", "new.gif", "new.gif"]))
    expect(listed(queryClient, "")?.[0]).toEqual(other)

    // The server's version wins: here it also tidied the tags.
    answer(json({ ...gif, name: "new.gif", tags: ["tidy"] }))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(listed(queryClient, "")?.[1]).toMatchObject({ name: "new.gif", tags: ["tidy"] })
    expect(queryClient.getQueryData<GifItem>(queryKeys.gif("user-1", gif.id))?.tags).toEqual([
      "tidy",
    ])
    // Loaded pages are not fetched again; the other search, which may now differ, is stale.
    expect(calls.map((call) => call.method)).toEqual(["PATCH"])
    expect(queryClient.getQueryState(queryKeys.gifList("user-1", ""))?.isInvalidated).toBe(false)
    expect(queryClient.getQueryState(queryKeys.gifList("user-1", "old"))?.isInvalidated).toBe(true)
  })

  it("restores the cached values and reports the error when the server refuses", async () => {
    const calls = stubApi(() => apiError(400, "INVALID_REQUEST", "tags.0: Too long."))
    const queryClient = seededClient()
    const { result } = renderHook(() => useUpdateGif("user-1"), {
      wrapper: withClient(queryClient),
    })

    act(() => result.current.mutate({ id: gif.id, changes: { tags: ["x"] } }))

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.message).toBe("tags.0: Too long.")
    expect(queryClient.getQueryData(queryKeys.gif("user-1", gif.id))).toEqual(gif)
    expect(listed(queryClient, "")).toEqual([other, gif])
    expect(calls[0]).toMatchObject({
      method: "PATCH",
      path: `/gifs/${gif.id}`,
      body: { tags: ["x"] },
    })
  })
})

describe("forgetDeletedGif", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("drops the GIF from every loaded page and its detail entry", () => {
    stubApi(() => new Promise<Response>(() => {})) // the refresh afterwards never answers
    const queryClient = seededClient()

    forgetDeletedGif(queryClient, "user-1", gif.id)

    expect(listed(queryClient, "")).toEqual([other])
    expect(listed(queryClient, "old")).toEqual([])
    expect(queryClient.getQueryData(queryKeys.gif("user-1", gif.id))).toBeUndefined()
  })
})

describe("addUploadedGif", () => {
  afterEach(() => vi.unstubAllGlobals())
  const uploaded = gifItem({ id: "7f1c0c3e-0000-4000-8000-000000000003", name: "new.gif" })

  it("puts the GIF first in the library without reloading, and marks searches stale", () => {
    const calls = stubApi(() => json({ items: [], nextCursor: null }))
    const queryClient = seededClient()

    addUploadedGif(queryClient, "user-1", uploaded)
    addUploadedGif(queryClient, "user-1", uploaded) // a repeat never shows it twice

    expect(listed(queryClient, "")).toEqual([uploaded, other, gif])
    const library = queryClient.getQueryData<CachedGifList>(queryKeys.gifList("user-1", ""))
    expect(library?.pages[0]?.nextCursor).toBe("cursor-1")
    expect(queryClient.getQueryState(queryKeys.gifList("user-1", "old"))?.isInvalidated).toBe(true)
    expect(calls).toEqual([])
  })

  it("reloads the library if a next page was loading, as its answer would drop the GIF", async () => {
    const answers: ((response: Response) => void)[] = []
    const calls = stubApi(() => new Promise((resolve) => answers.push(resolve)))
    const queryClient = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity, retry: false } },
    })
    queryClient.setQueryData<CachedGifList>(queryKeys.gifList("user-1", ""), {
      pages: [{ items: [gif], nextCursor: "page-2" }],
      pageParams: [undefined],
    })
    const { result } = renderHook(() => useGifs("user-1", ""), {
      wrapper: withClient(queryClient),
    })
    // Read before it changes: TanStack only re-renders for the fields a component has read.
    expect(result.current.data).toEqual([gif])
    act(() => void result.current.fetchNextPage())
    await waitFor(() => expect(calls.map((call) => call.path)).toEqual(["/gifs?cursor=page-2"]))

    addUploadedGif(queryClient, "user-1", uploaded)

    await waitFor(() => expect(calls).toHaveLength(2))
    expect(calls[1]?.path).toBe("/gifs")
    answers[1]!(json({ items: [uploaded, gif], nextCursor: "page-2" }))
    await waitFor(() => expect(result.current.data).toEqual([uploaded, gif]))
  })
})

describe("useShareLink", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("marks the GIF shared on every loaded page without reloading them", async () => {
    const calls = stubApi(() => json({ url: "https://gifs.example.org/s/abc" }))
    const queryClient = seededClient()
    const { result } = renderHook(() => useShareLink("user-1"), {
      wrapper: withClient(queryClient),
    })

    act(() => result.current.mutate(gif.id))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(listed(queryClient, "")?.map((item) => item.isShared)).toEqual([false, true])
    expect(queryClient.getQueryData<GifItem>(queryKeys.gif("user-1", gif.id))?.isShared).toBe(true)
    expect(calls.map((call) => call.method)).toEqual(["POST"])
  })
})

/**
 * A client holding the GIF on the second page of the library, in another search, and in its
 * detail entry. Never refetches by itself.
 */
function seededClient() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  })
  queryClient.setQueryData(queryKeys.gifList("user-1", ""), cachedList([other], [gif]))
  queryClient.setQueryData(queryKeys.gifList("user-1", "old"), cachedList([gif]))
  queryClient.setQueryData(queryKeys.gif("user-1", gif.id), gif)
  return queryClient
}

function listed(queryClient: QueryClient, search: string) {
  return cachedItems(queryClient.getQueryData<CachedGifList>(queryKeys.gifList("user-1", search)))
}

function cachedNames(queryClient: QueryClient) {
  return [
    listed(queryClient, "")?.[1]?.name,
    listed(queryClient, "old")?.[0]?.name,
    queryClient.getQueryData<GifItem>(queryKeys.gif("user-1", gif.id))?.name,
  ]
}

function withClient(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}
