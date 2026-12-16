import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { apiError, json, stubApi } from "../../test/api-stub"
import { useUpdateGif } from "./gif-mutations"
import type { GifItem } from "./gifs"
import { queryKeys } from "./query-keys"

vi.mock("../features/auth/auth-client", () => import("../../test/auth-client-mock"))

const gif: GifItem = {
  id: "7f1c0c3e-0000-4000-8000-000000000001",
  name: "old.gif",
  tags: ["a"],
  sizeBytes: 10,
  createdAt: "2026-12-15T12:00:00.000Z",
  isShared: false,
}
const other: GifItem = { ...gif, id: "7f1c0c3e-0000-4000-8000-000000000002", name: "other.gif" }

describe("useUpdateGif", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("shows the change in every cached list and the detail before the server answers", async () => {
    let answer: (response: Response) => void = () => undefined
    stubApi(() => new Promise((resolve) => (answer = resolve)))
    const queryClient = seededClient()
    const { result } = renderHook(() => useUpdateGif("user-1"), {
      wrapper: withClient(queryClient),
    })

    act(() => result.current.mutate({ id: gif.id, changes: { name: "new.gif" } }))

    await waitFor(() => expect(cachedNames(queryClient)).toEqual(["new.gif", "new.gif", "new.gif"]))
    expect(queryClient.getQueryData<GifItem[]>(queryKeys.gifList("user-1", ""))?.[1]).toEqual(other)

    answer(json({ ...gif, name: "new.gif" }))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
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
    expect(queryClient.getQueryData(queryKeys.gifList("user-1", ""))).toEqual([gif, other])
    expect(calls[0]).toMatchObject({
      method: "PATCH",
      path: `/gifs/${gif.id}`,
      body: { tags: ["x"] },
    })
  })
})

/** A client holding the GIF in two searches and its detail entry. Never refetches by itself. */
function seededClient() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  })
  queryClient.setQueryData(queryKeys.gifList("user-1", ""), [gif, other])
  queryClient.setQueryData(queryKeys.gifList("user-1", "old"), [gif])
  queryClient.setQueryData(queryKeys.gif("user-1", gif.id), gif)
  return queryClient
}

function cachedNames(queryClient: QueryClient) {
  return [
    queryClient.getQueryData<GifItem[]>(queryKeys.gifList("user-1", ""))?.[0]?.name,
    queryClient.getQueryData<GifItem[]>(queryKeys.gifList("user-1", "old"))?.[0]?.name,
    queryClient.getQueryData<GifItem>(queryKeys.gif("user-1", gif.id))?.name,
  ]
}

function withClient(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}
