export const UNDO_WINDOW_MS = 6000

export type SendDelete = (id: string, options: { keepalive: boolean }) => Promise<void>

export type DeferredDeletes<T extends { id: string }> = ReturnType<typeof createDeferredDeletes<T>>

/**
 * Holds deletes back for an undo window before sending them. An item is "pending" from the
 * moment it is scheduled until its request settles, so the page can hide it all that time.
 * Plain TypeScript with a subscribe/getSnapshot pair, like the upload queue, so tests drive it
 * with fake timers and React reads it through `useSyncExternalStore`.
 */
export function createDeferredDeletes<T extends { id: string }>({
  send,
  delayMs = UNDO_WINDOW_MS,
  onSent,
  onFailed,
}: {
  send: SendDelete
  delayMs?: number
  /** Runs before the item stops being pending, so callers can drop it from their data first. */
  onSent?: (item: T) => void
  onFailed?: (item: T, error: unknown) => void
}) {
  const waiting = new Map<string, { item: T; timer: ReturnType<typeof setTimeout> }>()
  let pending: ReadonlySet<string> = new Set()
  const listeners = new Set<() => void>()

  function setPending(id: string, isPending: boolean) {
    const next = new Set(pending)
    if (isPending) next.add(id)
    else next.delete(id)
    pending = next
    listeners.forEach((listener) => listener())
  }

  async function commit(id: string, keepalive: boolean) {
    const entry = waiting.get(id)
    if (!entry) return
    clearTimeout(entry.timer)
    waiting.delete(id)
    try {
      await send(id, { keepalive })
      onSent?.(entry.item)
      setPending(id, false)
    } catch (error) {
      // The item comes back into view, and the caller explains why.
      setPending(id, false)
      onFailed?.(entry.item, error)
    }
  }

  return {
    /** Ids to hide: waiting for the undo window to end, or being deleted. */
    getPending: () => pending,

    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },

    schedule(item: T) {
      if (pending.has(item.id)) return
      const timer = setTimeout(() => void commit(item.id, false), delayMs)
      waiting.set(item.id, { item, timer })
      setPending(item.id, true)
    },

    /** Cancels a delete still in its undo window. False once its request has been sent. */
    undo(id: string): boolean {
      const entry = waiting.get(id)
      if (!entry) return false
      clearTimeout(entry.timer)
      waiting.delete(id)
      setPending(id, false)
      return true
    },

    /**
     * Sends every waiting delete now, e.g. before signing out. `keepalive` lets the requests
     * outlive the page when it is closing.
     */
    flush({ keepalive }: { keepalive: boolean }): Promise<void> {
      return Promise.all([...waiting.keys()].map((id) => commit(id, keepalive))).then(() => {})
    },
  }
}
