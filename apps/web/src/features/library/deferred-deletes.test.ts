import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createDeferredDeletes, UNDO_WINDOW_MS, type SendDelete } from "./deferred-deletes"

const a = { id: "a", name: "a.gif" }
const b = { id: "b", name: "b.gif" }

describe("deferred deletes", () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it("hides an item at once and deletes it when the undo window ends", async () => {
    const { deletes, send, onSent } = setup()
    deletes.schedule(a)
    expect(deletes.getPending()).toEqual(new Set(["a"]))
    expect(send).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS)
    expect(send).toHaveBeenCalledWith("a", { keepalive: false })
    expect(onSent).toHaveBeenCalledWith(a)
    expect(deletes.getPending().size).toBe(0)
  })

  it("keeps the item hidden while its request is in flight", async () => {
    let finish = () => {}
    const { deletes } = setup(() => new Promise<void>((resolve) => (finish = resolve)))
    deletes.schedule(a)

    await vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS)
    expect(deletes.getPending().has("a")).toBe(true)
    expect(deletes.undo("a")).toBe(false)

    finish()
    await vi.runAllTimersAsync()
    expect(deletes.getPending().has("a")).toBe(false)
  })

  it("undoes a delete within the window, and never sends it", async () => {
    const { deletes, send } = setup()
    deletes.schedule(a)

    expect(deletes.undo("a")).toBe(true)
    expect(deletes.getPending().size).toBe(0)
    await vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS)
    expect(send).not.toHaveBeenCalled()
  })

  it("shows the item again and reports the error when the delete fails", async () => {
    const error = new Error("refused")
    const { deletes, onSent, onFailed } = setup(() => Promise.reject(error))
    deletes.schedule(a)

    await vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS)
    expect(deletes.getPending().size).toBe(0)
    expect(onFailed).toHaveBeenCalledWith(a, error)
    expect(onSent).not.toHaveBeenCalled()
  })

  it("sends every waiting delete at once on flush, and not again later", async () => {
    const { deletes, send } = setup()
    deletes.schedule(a)
    deletes.schedule(b)

    await deletes.flush({ keepalive: true })
    expect(send.mock.calls).toEqual([
      ["a", { keepalive: true }],
      ["b", { keepalive: true }],
    ])
    await vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS)
    expect(send).toHaveBeenCalledTimes(2)
  })

  it("notifies subscribers of every change", async () => {
    const { deletes } = setup()
    const listener = vi.fn()
    deletes.subscribe(listener)

    deletes.schedule(a)
    deletes.undo("a")
    deletes.schedule(a)
    await deletes.flush({ keepalive: false })
    expect(listener).toHaveBeenCalledTimes(4)
  })
})

function setup(sendImpl: SendDelete = () => Promise.resolve()) {
  const send = vi.fn(sendImpl)
  const onSent = vi.fn()
  const onFailed = vi.fn()
  const deletes = createDeferredDeletes<typeof a>({ send, onSent, onFailed })
  return { deletes, send, onSent, onFailed }
}
