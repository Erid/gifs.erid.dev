import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useState, useSyncExternalStore } from "react"
import { queryKeys } from "../../api/query-keys"
import { uploadGif } from "../../api/upload-gif"
import { createUploadQueue } from "./upload-queue"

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

  const entries = useSyncExternalStore(queue.subscribe, queue.getEntries)
  return { entries, addFiles: queue.add, clearFinished: queue.clearFinished }
}
