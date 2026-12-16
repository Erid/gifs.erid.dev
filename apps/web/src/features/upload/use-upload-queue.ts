import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useState, useSyncExternalStore } from "react"
import { queryKeys } from "../../api/query-keys"
import { uploadGif } from "../../api/upload-gif"
import { createUploadQueue } from "./upload-queue"
import { useOnlineStatus } from "@/lib/use-online-status"

/**
 * The signed-in user's upload queue. Each finished upload refreshes the GIF list, so files appear
 * one by one. Mount it under a component keyed by user ID so a new account gets a fresh queue.
 */
export function useUploadQueue(userId: string) {
  const queryClient = useQueryClient()
  const [queue] = useState(() =>
    createUploadQueue({
      upload: uploadGif,
      onUploaded: () => void queryClient.invalidateQueries({ queryKey: queryKeys.gifs(userId) }),
    }),
  )
  useEffect(() => () => queue.abortAll(), [queue])

  // Files added while offline wait in the queue and start once the browser is back online.
  const online = useOnlineStatus()
  useEffect(() => (online ? queue.resume() : queue.pause()), [online, queue])

  const entries = useSyncExternalStore(queue.subscribe, queue.getEntries)
  return { entries, addFiles: queue.add, clearFinished: queue.clearFinished }
}
